/**
 * Create or update a language's lexicon from the English-Wiktionary
 * Wiktextract extract on kaikki.org. Run by the maintainer, never in CI:
 *
 *   npm run lexicon:update -- fr
 *   npm run lexicon:update -- fr --file <extract.jsonl.gz> --version 2026-10-01
 *
 * See docs/specs/linking-notes-to-lexemes (journeys J1 and J2).
 */
import { createReadStream, createWriteStream } from 'node:fs'
import { mkdir, readdir, readFile, rename, rm, stat, writeFile } from 'node:fs/promises'
import { join, relative, resolve } from 'node:path'
import { createInterface } from 'node:readline'
import { Readable, Transform } from 'node:stream'
import { pipeline } from 'node:stream/promises'
import { pathToFileURL } from 'node:url'
import { createGunzip, createGzip } from 'node:zlib'
import {
  classifyCoverage,
  countByPartOfSpeech,
  diffLexicons,
  languagePack,
  lexiconDirectory,
  validSourceDate,
  pluralFiles,
  lexiconLanguages,
  LexiconBuilder,
  normaliseLemma,
  nounClass,
  partitionLexemes,
  serialiseManifest,
  byteLength,
  type LanguagePack,
  type CoverageStatus,
  type Lexeme,
  type LexiconManifest,
  type SkipReason,
} from '../src/core/lexicon'
import { NounCounterparts } from './noun-counterparts'
import { contentHash, nextVersion, readPublication } from './lexicon-publication'
import { languageName } from '../src/core/model'
import { parseRows } from '../src/infra/importExport/csv'

export const SOURCE_PAGE = 'https://kaikki.org/dictionary/rawdata.html'
export const SOURCE_URL = 'https://kaikki.org/dictionary/raw-wiktextract-data.jsonl.gz'
export const LICENCE = 'CC BY-SA 4.0 (Wiktionary contributors, via Wiktextract and kaikki.org)'
/** Stop rather than publish when more than this share of read lines is unreadable. */
export const BAD_LINE_LIMIT = 0.01

/** An expected failure: the message is shown and nothing is published. */
export class UpdateError extends Error {}

export interface UpdateOptions {
  language: string
  /** Repository root. */
  root: string
  /** A local extract, instead of downloading. Needs `version`. */
  file?: string
  version?: string
  log?: (line: string) => void
  now?: () => number
  fetch?: typeof fetch
}

export interface UpdateResult {
  manifest: LexiconManifest
  outputDirectory: string
}

export async function updateLexicon(options: UpdateOptions): Promise<UpdateResult> {
  const { language, root } = options
  const log = options.log ?? ((line: string) => console.log(line))
  const pack = languagePack(language)
  if (!pack) throw new UpdateError(`No lexicon for '${language}'. Supported: ${lexiconLanguages().join(', ')}`)
  if (options.file && !options.version) throw new UpdateError('--file needs --version, the source dump date (YYYY-MM-DD)')
  if (options.version && !validSourceDate(options.version)) throw new UpdateError(`Version must be a date (YYYY-MM-DD), not '${options.version}'`)

  const { file, version: sourceDate, cache } = options.file
    ? { file: resolve(options.file), version: options.version! }
    : await downloadSource(root, language, log, options.fetch ?? fetch)

  if (!validSourceDate(sourceDate)) throw new UpdateError('Invalid source date')
  const read = await readExtract(file, pack, log, cache)
  const lexemes = read.builder.lexemes()
  if (!lexemes.length) throw new UpdateError(`No ${language} lexemes found in ${file}`)

  const lexiconRoot = join(root, 'public', 'lexicon')
  const outputDirectory = join(lexiconRoot, language)
  const previous = await readPublished(outputDirectory, language)
  const { files, split } = partitionLexemes(lexemes)
  const index = pluralFiles(lexemes, split, pack)
  const hash = contentHash(files, split, index)
  if (read.bad.count) log(`Unreadable lines: ${number(read.bad.count)}. ${read.bad.examples.join('; ')}`)
  if (read.unmapped.size) {
    const top = [...read.unmapped].sort((a, b) => b[1] - a[1]).slice(0, 10)
    log(`Inflected forms with no feature key: ${number([...read.unmapped.values()].reduce((a, b) => a + b, 0))}. Most common: ${top.map(([tags, count]) => `${tags} ×${count}`).join('; ')}`)
  }

  // Date-only snapshots may already be cached with different bytes.
  if (previous?.manifest.contentHash === hash) {
    log(`No content changes. Keeping ${language} lexicon ${previous.manifest.version}.`)
    await reportCoverage(root, pack, lexemes, log)
    return { manifest: previous.manifest, outputDirectory }
  }
  const version = nextVersion(previous?.manifest.version, (options.now ?? Date.now)())
  const manifest: LexiconManifest = {
    language, version, sourceDate, contentHash: hash,
    source: `kaikki.org raw-wiktextract-data, enwiktionary dump ${sourceDate}`,
    licence: LICENCE,
    counts: countByPartOfSpeech(lexemes),
    split,
    pluralFiles: index,
    files: Object.fromEntries([...files].map(([name, text]) => [name, byteLength(text)])),
  }
  await publish(lexiconRoot, language, lexiconDirectory(version), files, serialiseManifest(manifest))

  const name = languageName(language) ?? language
  const totalBytes = Object.values(manifest.files).reduce((sum, size) => sum + size, 0)
  log(`${name} lexicon ${version}: ${number(manifest.counts.noun)} nouns, ${number(manifest.counts.verb)} verbs, ${number(manifest.counts.adj)} adjectives in ${number(files.size)} files, ${megabytes(totalBytes)}.`)
  log(`Skipped: ${describeSkips(read.skipped, pack)}.`)
  if (split.length) log(`Split by a third letter: ${split.join(', ')}.`)
  if (previous) reportChanges(previous.lexemes, lexemes, log)
  await reportCoverage(root, pack, lexemes, log)
  return { manifest, outputDirectory }
}

/** Download the current extract into `data-src/`, resuming a partial download. */
async function downloadSource(root: string, language: string, log: (line: string) => void, fetcher: typeof fetch): Promise<{ file: string; version: string; cache?: string }> {
  let page: string
  try {
    const response = await fetcher(SOURCE_PAGE)
    if (!response.ok) {
      // noinspection ExceptionCaughtLocallyJS
      throw new Error(`HTTP ${response.status}`)
    }
    page = await response.text()
  } catch (error) {
    throw new UpdateError(`Cannot read ${SOURCE_PAGE}: ${message(error)}`)
  }
  const version = /dump dated (\d{4}-\d{2}-\d{2})/.exec(page)?.[1]
  if (!version) throw new UpdateError(`Cannot find the dump date on ${SOURCE_PAGE}`)

  const directory = join(root, 'data-src')
  const cache = join(directory, `${language}-wikextract-data-${version}.jsonl.gz`)
  if (await exists(cache)) {
    log(`Using ${relative(root, cache)}.`)
    return { file: cache, version }
  }
  const file = join(directory, `raw-wiktextract-data-${version}.jsonl.gz`)
  if (await exists(file)) {
    log(`Using ${relative(root, file)}, already downloaded.`)
    return { file, version, cache }
  }
  await mkdir(directory, { recursive: true })
  const part = `${file}.part`
  try {
    let start = (await stat(part).catch(() => null))?.size ?? 0
    const response = await fetcher(SOURCE_URL, start ? { headers: { Range: `bytes=${start}-` } } : {})
    if (start && response.status !== 206) start = 0
    if (!response.ok || !response.body) {
      // noinspection ExceptionCaughtLocallyJS
      throw new Error(`HTTP ${response.status}`)
    }
    const total = start + Number(response.headers.get('content-length') ?? Number.NaN)
    log(`Downloading ${SOURCE_URL} (dump ${version})${start ? `, resuming at ${megabytes(start)}` : ''}…`)
    let received = start
    let reported = 0
    const progress = new Transform({
      transform(chunk: Buffer, _encoding, done) {
        received += chunk.length
        if (received - reported >= 250_000_000) {
          reported = received
          log(`  ${megabytes(received)}${Number.isFinite(total) ? ` of ${megabytes(total)}` : ''}`)
        }
        done(null, chunk)
      },
    })
    await pipeline(Readable.fromWeb(response.body as import('node:stream/web').ReadableStream), progress, createWriteStream(part, { flags: start ? 'a' : 'w' }))
    if (Number.isFinite(total) && received !== total) {
      // noinspection ExceptionCaughtLocallyJS
      throw new Error(`received ${received} of ${total} bytes`)
    }
    await rename(part, file)
  } catch (error) {
    throw new UpdateError(`Cannot download ${SOURCE_URL}: ${message(error)}. Run again to resume.`)
  }
  return { file, version, cache }
}

interface ReadResult {
  builder: LexiconBuilder
  skipped: Map<SkipReason, number>
  bad: { count: number; examples: string[] }
  unmapped: Map<string, number>
}

/** Stream the gzipped JSON Lines extract and keep the language's lexemes. */
async function readExtract(file: string, pack: LanguagePack, log: (line: string) => void, cache?: string): Promise<ReadResult> {
  const { code: language } = pack
  const builder = new LexiconBuilder()
  const nouns = new NounCounterparts(pack)
  const skipped = new Map<SkipReason, number>()
  const bad = { count: 0, examples: [] as string[] }
  const unmapped = new Map<string, number>()
  const countUnmapped = (values: string[]) => {
    for (const tags of values) unmapped.set(tags, (unmapped.get(tags) ?? 0) + 1)
  }
  const skip = (reason: SkipReason) => skipped.set(reason, (skipped.get(reason) ?? 0) + 1)
  // A cheap text test avoids parsing the many lines that cannot be in the
  // language. Those lines are only checked to be one whole JSON object, so a
  // wrong or broken file still counts as unreadable; gzip's checksum already
  // catches corrupted bytes.
  const mentions = new RegExp(`"lang_code"\\s*:\\s*"${language}"`)
  const wholeObject = (line: string) => line.startsWith('{') && line.endsWith('}')
  let lines = 0
  let matching = 0
  let unreadable = 0
  log(`Reading ${file}…`)
  async function* convert() {
    const source = createReadStream(file)
    const input = createGunzip()
    source.on('error', (error) => input.destroy(error))
    source.pipe(input)
    const reader = createInterface({ input, crlfDelay: Number.POSITIVE_INFINITY })
    try {
      for await (const line of reader) {
        lines++
        if (lines % 2_000_000 === 0) log(`  ${number(lines)} lines, ${number(builder.size)} lexemes`)
        if (!line.trim()) continue
        const text = line.trim()
        let record: unknown
        if (!mentions.test(text) && wholeObject(text)) { skip('other-language'); continue }
        try {
          record = JSON.parse(text)
        } catch {
          record = undefined
        }
        const result = record === undefined ? { kind: 'bad' as const, reason: 'not valid JSON' } : pack.fromWiktextract(record)
        if (cache && record && typeof record === 'object' && 'lang_code' in record && record.lang_code === language) {
          matching++
          if (result.kind === 'bad') unreadable++
          yield line + '\n'
        }
        if (nouns.collect(record, result)) continue
        if (result.kind === 'bad') {
          bad.count++
          if (bad.examples.length < 10) bad.examples.push(`line ${lines}: ${result.reason}`)
        } else if (result.kind === 'skipped') skip(result.reason)
        else {
          builder.add(result.lexeme)
          countUnmapped(result.unmapped)
        }
      }
    } finally {
      reader.close()
      source.destroy()
      input.destroy()
    }
  }

  const temporary = cache && `${cache}.${process.pid}.part`
  try {
    if (temporary) {
      await pipeline(convert(), createGzip({ level: 1 }), createWriteStream(temporary))
    } else {
      // Without a cache destination conversion consumes the input without yielding.
      await convert().next()
    }
    if (!lines) {
      // noinspection ExceptionCaughtLocallyJS
      throw new UpdateError(`Cannot read ${file}: the file is empty`)
    }
    if (bad.count > lines * BAD_LINE_LIMIT) {
      // noinspection ExceptionCaughtLocallyJS
      throw new UpdateError(`Too many unreadable lines (${number(bad.count)}). Check the download. ${bad.examples.join('; ')}`)
    }
    nouns.resolve(builder, () => skip('inflected-form'), countUnmapped, log)
    if (cache && temporary && builder.size) {
      // A small subset can exceed the limit even though the full dump passed.
      if (unreadable <= matching * BAD_LINE_LIMIT) {
        await rename(temporary, cache)
        log(`Cached ${number(matching)} records in ${cache}.`)
      } else log('Skipping language cache: more than 1% of matching records are unreadable.')
    }
  } catch (error) {
    if (error instanceof UpdateError) throw error
    throw new UpdateError(`Cannot read ${file}: ${message(error)}`)
  } finally {
    if (temporary) await rm(temporary, { force: true })
  }
  return { builder, skipped, bad, unmapped }
}

async function readPublished(directory: string, language: string) {
  try {
    if (!await exists(directory)) return
    return await readPublication(directory, language)
  } catch (error) {
    throw new UpdateError(`Cannot verify published lexicon ${language}: ${message(error)}`)
  }
}

/**
 * Write the new version beside the published one, then swap folders, so a
 * failure leaves `public/lexicon/<language>` as it was.
 */
async function publish(lexiconRoot: string, language: string, version: string, files: Map<string, string>, manifest: string): Promise<void> {
  const staging = join(lexiconRoot, `.${language}-new-${process.pid}`)
  const retired = join(lexiconRoot, `.${language}-old-${process.pid}`)
  const target = join(lexiconRoot, language)
  try {
    await rm(staging, { recursive: true, force: true })
    await mkdir(join(staging, version), { recursive: true })
    for (const [name, text] of files) await writeFile(join(staging, version, `${name}.json`), text)
    await writeFile(join(staging, 'manifest.json'), manifest)
    await readPublication(staging, language)
    const hadTarget = await exists(target)
    if (hadTarget) await rename(target, retired)
    try {
      await rename(staging, target)
    } catch (error) {
      if (hadTarget) await rename(retired, target)
      // noinspection ExceptionCaughtLocallyJS
      throw error
    }
    await rm(retired, { recursive: true, force: true })
  } catch (error) {
    await rm(staging, { recursive: true, force: true })
    throw new UpdateError(`Cannot write ${target}: ${message(error)}`)
  }
}

function reportChanges(previous: readonly Lexeme[], lexemes: readonly Lexeme[], log: (line: string) => void): void {
  const diff = diffLexicons(previous, lexemes)
  log(`Changes: ${number(diff.added.length)} added, ${number(diff.removed.length)} removed, ${number(diff.changed.length)} changed.`)
  const lemmas = new Map<string, string[]>()
  for (const id of diff.added) {
    const lemma = id.split(':')[1]!
    lemmas.set(lemma, [...(lemmas.get(lemma) ?? []), id])
  }
  for (const id of diff.removed) {
    const replacements = lemmas.get(id.split(':')[1]!)
    log(`  Removed ${id}${replacements ? `; added ${replacements.join(', ')}` : ''}`)
  }
  for (const change of diff.changed.slice(0, 50)) {
    const fields = change.fields.length > 6 ? [...change.fields.slice(0, 5), `${change.fields.length - 5} more`] : change.fields
    log(`  Changed ${change.id}: ${fields.join(', ')}`)
  }
  if (diff.changed.length > 50) log(`  …and ${number(diff.changed.length - 50)} more changed.`)
}

const coverageLabels: Record<CoverageStatus, string> = {
  'found': 'found',
  'several': 'several matches',
  'not-a-word': 'not words',
  'not-found': 'not found',
  'disagreement': 'disagreements',
}

/** Check every `data/<language>-*\/*.csv` against the new lexicon. Gaps are information only. */
async function reportCoverage(root: string, pack: LanguagePack, lexemes: readonly Lexeme[], log: (line: string) => void): Promise<void> {
  const { code: language } = pack
  const plurals = new Map<string, Lexeme[]>()
  const index = new Map<string, Lexeme[]>()
  for (const lexeme of lexemes) {
    const key = normaliseLemma(lexeme.lemma)
    index.set(key, [...(index.get(key) ?? []), lexeme])
    for (const form of pack.plurals(lexeme)) {
      const plural = normaliseLemma(form)
      plurals.set(plural, [...(plurals.get(plural) ?? []), lexeme])
    }
  }
  const dataDirectory = join(root, 'data')
  const folders = (await readdir(dataDirectory, { withFileTypes: true }).catch(() => []))
    .filter((entry) => entry.isDirectory() && entry.name.startsWith(`${language}-`))
    .map((entry) => entry.name)
    .sort()
  for (const folder of folders) {
    const csvFiles = (await readdir(join(dataDirectory, folder))).filter((name) => name.endsWith('.csv')).sort()
    for (const csv of csvFiles) {
      const path = join(dataDirectory, folder, csv)
      const label = relative(root, path)
      let rows: string[][]
      try {
        rows = parseRows((await readFile(path, 'utf8')).replace(/^\uFEFF/, ''), ',')
      } catch (error) {
        log(`Coverage ${label}: cannot read (${message(error)}).`)
        continue
      }
      const column = rows[0]?.findIndex((cell) => cell.trim().toLowerCase() === language) ?? -1
      if (column < 0) {
        log(`Coverage ${label}: no '${language}' column.`)
        continue
      }
      const counts = new Map<CoverageStatus, number>()
      const details: string[] = []
      let total = 0
      rows.forEach((row, index_) => {
        const text = row[column]?.trim()
        if (index_ === 0 || !text) return
        total++
        const content = pack.extract(text)
        const cleaned = pack.clean(content.targetText, content.grammar)
        const candidates = new Set<Lexeme>()
        if (cleaned.kind === 'word') {
          const key = normaliseLemma(cleaned.lemma)
          for (const word of index.get(key) ?? []) candidates.add(word)
          if (cleaned.hints.plural) for (const word of plurals.get(key) ?? []) candidates.add(word)
        }
        const coverage = classifyCoverage(cleaned, [...candidates])
        counts.set(coverage.status, (counts.get(coverage.status) ?? 0) + 1)
        if (coverage.status === 'not-found') details.push(`  row ${index_ + 1} ${text}: not found`)
        if (coverage.status === 'disagreement') details.push(`  row ${index_ + 1} ${text}: ${coverage.detail}`)
      })
      const found = (counts.get('found') ?? 0) + (counts.get('several') ?? 0)
      const rest = (['several', 'not-a-word', 'not-found', 'disagreement'] as const).map((status) => `${counts.get(status) ?? 0} ${coverageLabels[status]}`)
      log(`Coverage ${label}: ${found} of ${total} found (${rest.join(', ')}).`)
      for (const line of details) log(line)
    }
  }
}

const skipLabels: Record<SkipReason, string> = {
  'other-language': 'other languages',
  'other-part-of-speech': 'other parts of speech',
  'inflected-form': 'inflected-form entries',
  'multi-word': 'phrases',
  'missing-noun-class': 'nouns with no class',
  'not-an-entry': 'redirects',
}

function describeSkips(skipped: ReadonlyMap<SkipReason, number>, pack: LanguagePack): string {
  const labels = { ...skipLabels }
  const field = nounClass(pack)
  if (field) labels['missing-noun-class'] = 'nouns with no ' + field.label.toLowerCase()
  const parts = (Object.keys(skipLabels) as SkipReason[]).filter((reason) => skipped.get(reason)).map((reason) => `${number(skipped.get(reason)!)} ${labels[reason]}`)
  return parts.length ? parts.join(', ') : 'nothing'
}

const number = (value: number) => value.toLocaleString('en-GB')
const megabytes = (bytes: number) => `${(bytes / 1_000_000).toFixed(1)} MB`
const message = (error: unknown) => (error instanceof Error ? error.message : String(error))
async function exists(path: string) {
  try {
    await stat(path)
    return true
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return false
    throw error
  }
}

export function parseArguments(args: readonly string[]): Omit<UpdateOptions, 'root'> {
  const [language, ...rest] = args
  if (!language || language.startsWith('-')) throw new UpdateError('Usage: npm run lexicon:update -- <language> [--file <extract.jsonl.gz> --version <YYYY-MM-DD>]')
  const options: Omit<UpdateOptions, 'root'> = { language }
  for (let i = 0; i < rest.length; i += 2) {
    const [flag, value] = [rest[i], rest[i + 1]]
    if (!value) throw new UpdateError(`${flag} needs a value`)
    if (flag === '--file') options.file = value
    else if (flag === '--version') options.version = value
    else throw new UpdateError(`Unknown option ${flag}`)
  }
  return options
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  try {
    await updateLexicon({ ...parseArguments(process.argv.slice(2)), root: process.cwd() })
  } catch (error) {
    if (!(error instanceof UpdateError)) throw error
    console.error(error.message)
    process.exitCode = 1
  }
}
