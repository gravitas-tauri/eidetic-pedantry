import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { gzipSync } from 'node:zlib'
import { parseArguments, SOURCE_PAGE, SOURCE_URL, updateLexicon, UpdateError, type UpdateOptions } from '../scripts/lexicon-update'

const noun = (word: string, gender: string, plural = `${word}s`) => ({
  word, pos: 'noun', lang_code: 'fr', senses: [{ glosses: ['…'] }],
  head_templates: [{ name: 'fr-noun', args: { 1: gender } }], forms: [{ form: plural, tags: ['plural'] }],
})

const records = [
  noun('oasis', 'f', 'oasis'),
  noun('livre', 'm'),
  noun('livre', 'f'),
  noun('plaine', 'f'),
  { word: 'produire', pos: 'verb', lang_code: 'fr', senses: [{}], forms: [{ form: 'produisons', tags: ['first-person', 'indicative', 'plural', 'present'] }] },
  { word: 'marocain', pos: 'adj', lang_code: 'fr', senses: [{}], forms: [{ form: 'marocaine', tags: ['feminine'] }] },
  { word: 'livre', pos: 'verb', lang_code: 'fr', senses: [{ form_of: [{ word: 'livrer' }], tags: ['form-of'] }] },
  noun('faire partie', 'f'),
  { word: 'vite', pos: 'adv', lang_code: 'fr', senses: [{}] },
  { ...noun('Haus', 'n'), lang_code: 'de' },
  { word: 'house', pos: 'noun', lang_code: 'en', senses: [{}], translations: [{ lang_code: 'fr', word: 'maison' }] },
]

const csv = [
  'fr,de,context,source',
  "l'oasis (f.),die Oase,,",
  'la livre,das Pfund,,',
  'le livre,das Buch,,',
  'le Maroc,Marokko,,',
  'ne ... pas ... pour autant,trotzdem nicht,,',
  'marocain/marocaine (adj.),marokkanisch,,',
  "l'oasis (m.),die Oase,,",
  '',
].join('\n')

let root: string
let lines: string[]

beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), 'lexicon-update-'))
  lines = []
  await mkdir(join(root, 'data', 'fr-de'), { recursive: true })
  await writeFile(join(root, 'data', 'fr-de', 'sample.csv'), csv)
})

afterEach(async () => {
  await rm(root, { recursive: true, force: true })
})

async function extract(name: string, content: readonly unknown[], extraLines: readonly string[] = []) {
  const path = join(root, name)
  await writeFile(path, gzipSync([...content.map((record) => JSON.stringify(record)), ...extraLines].join('\n')))
  return path
}

function run(options: Partial<UpdateOptions> = {}) {
  return updateLexicon({ language: 'fr', root, version: '2026-10-01', log: (line) => lines.push(line), ...options })
}

/** Every file under public/lexicon with its contents, to show nothing changed. */
async function published(): Promise<Record<string, string>> {
  const result: Record<string, string> = {}
  const walk = async (directory: string): Promise<void> => {
    for (const entry of await readdir(directory, { withFileTypes: true }).catch(() => [])) {
      const path = join(directory, entry.name)
      if (entry.isDirectory()) await walk(path)
      else result[path.slice(root.length)] = await readFile(path, 'utf8')
    }
  }
  await walk(join(root, 'public', 'lexicon'))
  return result
}

describe('creating a lexicon (J1)', () => {
  it('publishes only single-word nouns, verbs and adjectives of the language, with a manifest', async () => {
    await run({ file: await extract('source.jsonl.gz', records) })
    const files = await published()
    expect(Object.keys(files).sort()).toEqual([
      '/public/lexicon/fr/2026-10-01/li.json',
      '/public/lexicon/fr/2026-10-01/ma.json',
      '/public/lexicon/fr/2026-10-01/oa.json',
      '/public/lexicon/fr/2026-10-01/pl.json',
      '/public/lexicon/fr/2026-10-01/pr.json',
      '/public/lexicon/fr/manifest.json',
    ])
    expect(files['/public/lexicon/fr/2026-10-01/li.json']).toBe(
      '[\n{"id":"fr:livre:noun:f","lemma":"livre","pos":"noun","gender":"f","forms":{"pl":["livres"]},"tags":[]},\n'
      + '{"id":"fr:livre:noun:m","lemma":"livre","pos":"noun","gender":"m","forms":{"pl":["livres"]},"tags":[]}\n]\n')
    expect(JSON.parse(files['/public/lexicon/fr/manifest.json']!)).toEqual({
      language: 'fr', version: '2026-10-01',
      source: 'kaikki.org raw-wiktextract-data, enwiktionary dump 2026-10-01',
      licence: 'CC BY-SA 4.0 (Wiktionary contributors, via Wiktextract and kaikki.org)',
      counts: { noun: 4, verb: 1, adj: 1 }, split: [],
      files: Object.fromEntries(['li', 'ma', 'oa', 'pl', 'pr'].map((name) => [name, Buffer.byteLength(files[`/public/lexicon/fr/2026-10-01/${name}.json`]!)])),
    })
    expect(lines).toContain('French lexicon 2026-10-01: 4 nouns, 1 verbs, 1 adjectives in 5 files, 0.0 MB.')
    expect(lines).toContain('Skipped: 2 other languages, 1 other parts of speech, 1 inflected-form entries, 1 phrases.')
  })

  it('gives byte-identical output for the same input', async () => {
    const file = await extract('source.jsonl.gz', records)
    await run({ file })
    const first = await published()
    await run({ file })
    expect(await published()).toEqual(first)
  })

  it('reports coverage of the sample notes by row', async () => {
    await run({ file: await extract('source.jsonl.gz', records) })
    expect(lines).toContain('Coverage data/fr-de/sample.csv: 4 of 7 found (2 several matches, 1 not words, 1 not found, 1 disagreements).')
    expect(lines).toContain('  row 5 le Maroc: not found')
    expect(lines).toContain('  row 8 l\'oasis (m.): note says m., lexicon has noun f.')
  })
})

describe('updating a lexicon (J2)', () => {
  it('reports added, removed and changed lexemes and replaces the old version', async () => {
    await run({ file: await extract('old.jsonl.gz', records) })
    const newer = [...records.filter((record) => record.word !== 'plaine'), noun('dune', 'f'), noun('oasis', 'f', 'oasiss')]
      .filter((record, index, all) => !(record.word === 'oasis' && all.findIndex((other) => other.word === 'oasis') === index))
    await run({ file: await extract('new.jsonl.gz', newer), version: '2027-04-01' })
    expect(lines).toContain('Changes: 1 added, 1 removed, 1 changed.')
    expect(lines).toContain('  Removed fr:plaine:noun:f')
    expect(lines).toContain('  Changed fr:oasis:noun:f: forms.pl')
    expect(await readdir(join(root, 'public', 'lexicon', 'fr'))).toEqual(['2027-04-01', 'manifest.json'])
  })

  it('names a new lexeme with the same lemma as a removed one', async () => {
    await run({ file: await extract('old.jsonl.gz', [noun('oasis', 'm')]) })
    await run({ file: await extract('new.jsonl.gz', [noun('oasis', 'f')]), version: '2027-04-01' })
    expect(lines).toContain('  Removed fr:oasis:noun:m; added fr:oasis:noun:f')
  })
})

describe('when the update stops, nothing is published (E1–E3)', () => {
  let before: Record<string, string>

  beforeEach(async () => {
    await run({ file: await extract('good.jsonl.gz', records) })
    before = await published()
    lines = []
  })

  async function expectFailure(options: Partial<UpdateOptions>, message: RegExp) {
    await expect(run(options)).rejects.toThrow(message)
    await expect(run(options)).rejects.toBeInstanceOf(UpdateError)
    expect(await published()).toEqual(before)
  }

  it('on a missing file', async () => {
    await expectFailure({ file: join(root, 'missing.jsonl.gz'), version: '2027-04-01' }, /^Cannot read .*missing\.jsonl\.gz: ENOENT/)
  })

  it('on a file that is not gzip', async () => {
    await writeFile(join(root, 'plain.jsonl'), JSON.stringify(records[0]))
    await expectFailure({ file: join(root, 'plain.jsonl'), version: '2027-04-01' }, /^Cannot read .*plain\.jsonl: incorrect header check/)
  })

  it('on a truncated gzip', async () => {
    const whole = gzipSync(records.map((record) => JSON.stringify(record)).join('\n'))
    await writeFile(join(root, 'cut.jsonl.gz'), whole.subarray(0, whole.length - 20))
    await expectFailure({ file: join(root, 'cut.jsonl.gz'), version: '2027-04-01' }, /^Cannot read .*cut\.jsonl\.gz: unexpected end of file/)
  })

  it('on more than 1% unreadable lines, and lists the first ones', async () => {
    const filler = Array.from({ length: 980 }, (_, index) => ({ word: `w${index}`, pos: 'noun', lang_code: 'en' }))
    const bad = Array.from({ length: 20 }, () => '{"lang_code": "fr", broken')
    await expectFailure({ file: await extract('bad.jsonl.gz', filler, bad), version: '2027-04-01' }, /^Too many unreadable lines \(20\)\. Check the download\. line 981: not valid JSON/)
  })

  it('on unreadable lines that do not mention the language', async () => {
    const filler = Array.from({ length: 979 }, (_, index) => ({ word: `w${index}`, pos: 'noun', lang_code: 'en' }))
    const broken = Array.from({ length: 20 }, (_, index) => (index % 2 ? '{"word": "house", "pos": "no' : '<html lang="en"><body>Not found</body></html>'))
    await expectFailure({ file: await extract('wrong.jsonl.gz', [noun('oasis', 'f', 'oasis'), ...filler], broken), version: '2027-04-01' }, /^Too many unreadable lines \(20\)\. Check the download\. line 981: not valid JSON/)
  })

  it('on an unknown language or one missing from the file', async () => {
    await expectFailure({ language: 'xx' }, /^No lexicon for 'xx'\. Supported: de, fr$/)
    await expectFailure({ file: await extract('german.jsonl.gz', [{ ...noun('Haus', 'n'), lang_code: 'de' }]), version: '2027-04-01' }, /^No fr lexemes found in /)
  })
})

it('skips and lists a few unreadable lines (E2)', async () => {
  const filler = Array.from({ length: 997 }, (_, index) => noun(`mot${index}`, 'm'))
  await run({ file: await extract('some-bad.jsonl.gz', filler, ['{"lang_code": "fr", x', '{"lang_code": "fr"}', '{"lang_code":"fr","pos":"noun"}']) })
  expect(lines).toContain('Unreadable lines: 3. line 998: not valid JSON; line 999: no word; line 1000: no word')
})

describe('downloading the source', () => {
  const page = '<p>The enwiktionary dump dated 2026-10-01 …</p>'
  const body = () => gzipSync(JSON.stringify(records[0]))

  it('finds the dump date, downloads into data-src and reuses the download', async () => {
    const requests: string[] = []
    const fetcher = (async (url: string) => {
      requests.push(url)
      return url === SOURCE_PAGE ? new Response(page) : new Response(body(), { headers: { 'content-length': String(body().length) } })
    }) as typeof fetch
    await run({ version: undefined, fetch: fetcher })
    await run({ version: undefined, fetch: fetcher })
    expect(requests).toEqual([SOURCE_PAGE, SOURCE_URL, SOURCE_PAGE])
    expect(await readdir(join(root, 'data-src'))).toEqual(['raw-wiktextract-data-2026-10-01.jsonl.gz'])
    expect(lines).toContain('Using data-src/raw-wiktextract-data-2026-10-01.jsonl.gz, already downloaded.')
  })

  it('resumes a partial download', async () => {
    const whole = body()
    await mkdir(join(root, 'data-src'))
    await writeFile(join(root, 'data-src', 'raw-wiktextract-data-2026-10-01.jsonl.gz.part'), whole.subarray(0, 10))
    let range: string | null = null
    const fetcher = (async (url: string, init?: RequestInit) => {
      if (url === SOURCE_PAGE) return new Response(page)
      range = new Headers(init?.headers).get('range')
      return new Response(whole.subarray(10), { status: 206, headers: { 'content-length': String(whole.length - 10) } })
    }) as typeof fetch
    await run({ version: undefined, fetch: fetcher })
    expect(range).toBe('bytes=10-')
    expect(await readFile(join(root, 'data-src', 'raw-wiktextract-data-2026-10-01.jsonl.gz'))).toEqual(whole)
  })

  it('stops with a resume hint when the download fails', async () => {
    const fetcher = (async (url: string) => (url === SOURCE_PAGE ? new Response(page) : new Response('gone', { status: 503 }))) as typeof fetch
    await expect(run({ version: undefined, fetch: fetcher })).rejects.toThrow(`Cannot download ${SOURCE_URL}: HTTP 503. Run again to resume.`)
    expect(await published()).toEqual({})
  })

  it('stops when the dump date cannot be found', async () => {
    const fetcher = (async () => new Response('<p>No date here</p>')) as typeof fetch
    await expect(run({ version: undefined, fetch: fetcher })).rejects.toThrow(`Cannot find the dump date on ${SOURCE_PAGE}`)
  })
})

describe('command-line arguments', () => {
  it('reads the language and optional file and version', () => {
    expect(parseArguments(['fr'])).toEqual({ language: 'fr' })
    expect(parseArguments(['fr', '--file', 'x.gz', '--version', '2026-10-01'])).toEqual({ language: 'fr', file: 'x.gz', version: '2026-10-01' })
  })

  it.each([[[]], [['--file', 'x']], [['fr', '--file']], [['fr', '--out', 'x']]])('rejects %j', (args) => {
    expect(() => parseArguments(args)).toThrow(UpdateError)
  })

  it('requires a version with a file, as a date', async () => {
    await expect(run({ file: 'x.gz', version: undefined })).rejects.toThrow('--file needs --version')
    await expect(run({ file: 'x.gz', version: 'latest' })).rejects.toThrow("Version must be a date (YYYY-MM-DD), not 'latest'")
  })
})

it('reports unmapped German inflections by sorted tags without counting deliberate omissions', async () => {
  const file = await extract('german.gz', [
    { lang_code: 'de', word: 'gehen', pos: 'verb', forms: [
      { form: 'geht', tags: ['present', 'third-person', 'singular'] },
      { form: 'ging', tags: ['past', 'singular'] },
      { form: 'gingst', tags: ['singular', 'past'] },
      { form: 'sein', tags: ['auxiliary'] },
      { form: 'ist gegangen', tags: ['perfect', 'multiword-construction'] },
      ...['class', 'table-tags', 'inflection-template', 'canonical', 'romanization', 'alternative',
        'nonstandard', 'obsolete', 'archaic'].map(tag => ({ form: 'ignored', tags: [tag] })),
    ] },
    { lang_code: 'de', word: 'Haus', pos: 'noun', senses: [{ tags: ['neuter'] }],
      forms: [{ form: 'Hause', tags: ['locative'] }] },
    { lang_code: 'de', word: 'gut', pos: 'adj', forms: [{ form: 'besser', tags: ['comparative', 'predicative'] }] },
  ])
  await run({ language: 'de', file })
  const warning = lines.find(line => line.startsWith('Inflected forms with no feature key'))
  expect(warning).toContain('Inflected forms with no feature key: 4.')
  expect(warning).toContain('verb: past singular ×2')
  expect(warning).toContain('noun: locative ×1')
  expect(warning).toContain('adj: comparative predicative ×1')
  const files = await published()
  expect(JSON.parse(files['/public/lexicon/de/2026-10-01/ge.json']!)).toEqual([
    { id: 'de:gehen:verb', lemma: 'gehen', pos: 'verb', forms: { 'ind.pres.3.sg': ['geht'] }, tags: ['aux:sein'] },
  ])
})
