import { createHash } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { compare, countByPartOfSpeech, lexiconDirectory, type Lexeme, type LexiconManifest } from '../src/core/lexicon'
import { validFile, validManifest } from '../src/infra/lexicon/validate'

/** Hash only the lookup data. Length prefixes separate arbitrary UTF-8 fields. */
export function contentHash(files: ReadonlyMap<string, string>, split: readonly string[],
  pluralFiles: LexiconManifest['pluralFiles']) {
  const hash = createHash('sha256')
  function field(text: string) {
    hash.update(String(Buffer.byteLength(text)) + ':').update(text)
  }
  field(JSON.stringify([...split].sort(compare)))
  field(JSON.stringify(Object.entries(pluralFiles ?? {}).sort(([a], [b]) => compare(a, b))))
  for (const key of [...files.keys()].sort(compare)) {
    field(key + '.json')
    field(files.get(key)!)
  }
  return 'sha256:' + hash.digest('hex')
}

export function nextVersion(previous: string | undefined, now: number) {
  // A date-only publication precedes midnight on that date in string order.
  const minimum = previous ? Date.parse(previous) + (previous.includes('T') ? 1 : 0) : now
  return new Date(Math.max(now, minimum)).toISOString()
}

/** Verify both the comparison baseline and the staged publication before a swap. */
export async function readPublication(directory: string, language: string) {
  const manifest: unknown = JSON.parse(await readFile(join(directory, 'manifest.json'), 'utf8'))
  if (!validManifest(manifest, language)) throw new Error('Invalid lexicon manifest')
  const files = new Map<string, string>()
  const lexemes: Lexeme[] = []
  for (const [name, size] of Object.entries(manifest.files)) {
    const path = join(directory, lexiconDirectory(manifest.version), name + '.json')
    const text = await readFile(path, 'utf8')
    const entries: unknown = JSON.parse(text)
    if (Buffer.byteLength(text) !== size || !validFile(entries, manifest, name)) {
      throw new Error('Invalid lexicon file ' + path)
    }
    files.set(name, text)
    lexemes.push(...entries)
  }
  const byId = new Map(lexemes.map(word => [word.id, word]))
  for (const word of lexemes) {
    for (const id of word.counterparts ?? []) {
      if (!byId.get(id)?.counterparts?.includes(word.id)) throw new Error('Invalid noun counterpart for ' + word.id)
    }
  }
  const counts = countByPartOfSpeech(lexemes)
  if (counts.verb !== manifest.counts.verb || counts.noun !== manifest.counts.noun || counts.adj !== manifest.counts.adj) {
    throw new Error('Incorrect lexicon counts')
  }
  if (manifest.contentHash && manifest.contentHash !== contentHash(files, manifest.split, manifest.pluralFiles)) {
    throw new Error('Lexicon content hash mismatch')
  }
  return { manifest, lexemes }
}
