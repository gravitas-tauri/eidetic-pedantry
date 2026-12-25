import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { mkdir, mkdtemp, readdir, readFile, rename, rm, stat, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { gunzipSync, gzipSync } from 'node:zlib'
import { contentHash, readPublication } from '../scripts/lexicon-publication'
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
  return updateLexicon({ language: 'fr', root, now: () => Date.parse('2026-12-23T09:15:30.000Z'), version: '2026-10-01', log: (line) => lines.push(line), ...options })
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
      '/public/lexicon/fr/2026-12-23T091530.000Z/li.json',
      '/public/lexicon/fr/2026-12-23T091530.000Z/ma.json',
      '/public/lexicon/fr/2026-12-23T091530.000Z/oa.json',
      '/public/lexicon/fr/2026-12-23T091530.000Z/pl.json',
      '/public/lexicon/fr/2026-12-23T091530.000Z/pr.json',
      '/public/lexicon/fr/manifest.json',
    ])
    expect(files['/public/lexicon/fr/2026-12-23T091530.000Z/li.json']).toBe(
      '[\n{"id":"fr:livre:noun:f","lemma":"livre","pos":"noun","gender":"f","forms":{"pl":["livres"]},"tags":[]},\n'
      + '{"id":"fr:livre:noun:m","lemma":"livre","pos":"noun","gender":"m","forms":{"pl":["livres"]},"tags":[]}\n]\n')
    expect(JSON.parse(files['/public/lexicon/fr/manifest.json']!)).toEqual({
      language: 'fr', version: '2026-12-23T09:15:30.000Z', sourceDate: '2026-10-01',
      contentHash: expect.stringMatching(/^sha256:[a-f0-9]{64}$/),
      source: 'kaikki.org raw-wiktextract-data, enwiktionary dump 2026-10-01',
      licence: 'CC BY-SA 4.0 (Wiktionary contributors, via Wiktextract and kaikki.org)',
      counts: { noun: 4, verb: 1, adj: 1 }, split: [],
      files: Object.fromEntries(['li', 'ma', 'oa', 'pl', 'pr'].map((name) => [name, Buffer.byteLength(files[`/public/lexicon/fr/2026-12-23T091530.000Z/${name}.json`]!)])),
    })
    expect(lines).toContain('French lexicon 2026-12-23T09:15:30.000Z: 4 nouns, 1 verbs, 1 adjectives in 5 files, 0.0 MB.')
    expect(lines).toContain('Skipped: 2 other languages, 1 other parts of speech, 1 inflected-form entries, 1 phrases.')
  })

  it('keeps publication bytes, paths and source credit even for a different source date', async () => {
    const file = await extract('source.jsonl.gz', records)
    await run({ file })
    const first = await published()
    const path = join(root, 'public/lexicon/fr/manifest.json')
    const before = await stat(path)
    await run({ file })
    await run({ file, version: '2027-04-01', now: () => { throw Error('Unexpected clock read') } })
    expect(await published()).toEqual(first)
    expect((await stat(path)).ino).toBe(before.ino)
    expect(lines.filter(line => line.includes('No content changes'))).toHaveLength(2)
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
    expect(await readdir(join(root, 'public', 'lexicon', 'fr'))).toEqual(['2026-12-23T091530.001Z', 'manifest.json'])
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

  it('on a candidate with an invalid lexeme identity', async () => {
    await expectFailure({ file: await extract('invalid.gz', [noun('a:b', 'm')]) }, /Invalid lexicon file/)
  })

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

it('reports new source warnings even when the published content is unchanged', async () => {
  const house = { lang_code: 'de', word: 'Haus', pos: 'noun', senses: [{ tags: ['neuter'] }] }
  await run({ language: 'de', file: await extract('clean.gz', [house]) })
  const before = await published()
  lines = []

  const otherLanguages = Array.from({ length: 98 }, () => noun('livre', 'm'))
  const file = await extract('warnings.gz', [
    { ...house, forms: [{ form: 'Hause', tags: ['locative'] }] },
    ...otherLanguages,
  ], ['{"lang_code":"de", x'])
  await run({ language: 'de', file })

  expect(lines).toContain('Unreadable lines: 1. line 100: not valid JSON')
  expect(lines).toContain('Inflected forms with no feature key: 1. Most common: noun: locative ×1')
  expect(lines).toContainEqual(expect.stringContaining('No content changes'))
  expect(await published()).toEqual(before)
})

describe('downloading the source', () => {
  const page = '<p>The enwiktionary dump dated 2026-10-01 …</p>'
  const body = () => gzipSync(JSON.stringify(records[0]))

  const cache = 'fr-wikextract-data-2026-10-01.jsonl.gz'
  const raw = 'raw-wiktextract-data-2026-10-01.jsonl.gz'
  const automatic = { version: undefined, fetch: async () => new Response(page) }

  it('downloads once and reuses only complete records for the requested language and date', async () => {
    const data = gzipSync(records.map(record => JSON.stringify(record)).join('\n'))
    const requests: string[] = []
    const fetcher = (async (url: string) => {
      requests.push(url)
      return url === SOURCE_PAGE ? new Response(page) : new Response(data)
    }) as typeof fetch
    const directory = join(root, 'data-src')
    await mkdir(directory)
    await extract('data-src/de-wikextract-data-2026-10-01.jsonl.gz', [])
    await extract('data-src/fr-wikextract-data-2026-09-01.jsonl.gz', [])
    await run({ version: undefined, fetch: fetcher })
    const first = await published()
    const cached = gunzipSync(await readFile(join(directory, cache))).toString().trim().split('\n')
    expect(cached.map(line => JSON.parse(line))).toEqual(records.filter(record => record.lang_code === 'fr'))
    await rm(join(directory, raw))
    await run({ version: undefined, fetch: fetcher })
    expect(await published()).toEqual(first)
    expect(requests).toEqual([SOURCE_PAGE, SOURCE_URL, SOURCE_PAGE])
    expect(lines).toContain(`Using data-src/${cache}.`)
  })

  it('bypasses the cache for an explicit input and rejects corrupt cached gzip', async () => {
    await mkdir(join(root, 'data-src'))
    const path = join(root, 'data-src', cache)
    await writeFile(path, 'broken')
    await run({ file: await extract('local.gz', records) })
    const before = await published()
    await expect(run(automatic)).rejects.toThrow('Cannot read')
    expect(await published()).toEqual(before)
    expect(await readFile(path, 'utf8')).toBe('broken')
  })

  it('cleans up incomplete extracts and skips a subset that would fail validation on reuse', async () => {
    await mkdir(join(root, 'data-src'))
    const path = join(root, 'data-src', raw)
    await writeFile(path, body().subarray(0, -4))
    await expect(run(automatic)).rejects.toThrow('Cannot read')
    expect(await readdir(join(root, 'data-src'))).toEqual([raw])
    const mixed = [records[0], { lang_code: 'fr' }]
    await extract('data-src/' + raw, mixed)
    await expect(run(automatic)).rejects.toThrow('Too many unreadable')
    expect(await readdir(join(root, 'data-src'))).toEqual([raw])
    await extract('data-src/' + raw, [...mixed, ...Array(98).fill({ lang_code: 'de' })])
    await run(automatic)
    expect(await readdir(join(root, 'data-src'))).toEqual([raw])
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
  expect(JSON.parse(files['/public/lexicon/de/2026-12-23T091530.000Z/ge.json']!)).toEqual([
    { id: 'de:gehen:verb', lemma: 'gehen', pos: 'verb', forms: { 'ind.pres.3.sg': ['geht'] }, tags: ['aux:sein'] },
  ])
})

it('publishes same-size corrections with strictly increasing versions even if the clock goes back', async () => {
  const versions = []
  const hashes = new Set()
  for (const plural of ['ab', 'ac', 'ad']) {
    const file = await extract('same-source.gz', [noun('aa', 'm', plural)])
    const { manifest } = await run({ file, now: () => plural === 'ad' ? 0 : Date.parse('2026-12-23T12:00:00Z') })
    versions.push(manifest.version)
    hashes.add(manifest.contentHash)
    expect(manifest.sourceDate).toBe('2026-10-01')
  }
  expect(versions).toEqual(['2026-12-23T12:00:00.000Z', '2026-12-23T12:00:00.001Z', '2026-12-23T12:00:00.002Z'])
  expect(hashes.size).toBe(3)
})

it('hashes file boundaries and lookup indexes independently of insertion order', () => {
  const files = new Map([['aa', 'b'], ['bb', 'c']])
  const base = contentHash(files, [], {})
  expect(contentHash(new Map([...files].reverse()), [], undefined)).toBe(base)
  expect(contentHash(files, ['aa'], {})).not.toBe(base)
  expect(contentHash(files, [], { autres: ['bb'] })).not.toBe(base)
  expect(contentHash(new Map([['a', 'ab'], ['bb', 'c']]), [], {})).not.toBe(base)
})

it('publishes an identical legacy snapshot once and leaves the other language alone', async () => {
  const file = await extract('source.gz', records)
  const { manifest, outputDirectory } = await run({ file })
  const legacy = { ...manifest, version: '2026-12-23', contentHash: undefined, sourceDate: undefined }
  await rename(join(outputDirectory, '2026-12-23T091530.000Z'), join(outputDirectory, legacy.version))
  await writeFile(join(outputDirectory, 'manifest.json'), JSON.stringify(legacy))
  const other = join(root, 'public/lexicon/de')
  await mkdir(other)
  await writeFile(join(other, 'manifest.json'), 'untouched')
  const migrated = await run({ file, now: () => 0 })
  expect(migrated.manifest.version).toBe('2026-12-23T00:00:00.000Z')
  expect(migrated.manifest.contentHash).toBe(manifest.contentHash)
  expect(await readFile(join(other, 'manifest.json'), 'utf8')).toBe('untouched')
  const before = await published()
  await run({ file })
  expect(await published()).toEqual(before)
})

it('stops without replacing a publication whose content cannot be verified', async () => {
  const file = await extract('source.gz', records)
  const { outputDirectory } = await run({ file })
  const path = join(outputDirectory, 'manifest.json')
  const manifest = JSON.parse(await readFile(path, 'utf8'))
  manifest.contentHash = 'sha256:' + '0'.repeat(64)
  await writeFile(path, JSON.stringify(manifest))
  const before = await published()
  await expect(run({ file })).rejects.toThrow(/content hash mismatch/)
  expect(await published()).toEqual(before)
})

it('publishes an index-only correction with unchanged lexeme bytes', async () => {
  const file = await extract('source.gz', [noun('oeil', 'm', 'yeux')])
  const { manifest, outputDirectory } = await run({ file })
  expect(manifest.pluralFiles).toEqual({ yeux: ['oe'] })
  const data = await readFile(join(outputDirectory, '2026-12-23T091530.000Z/oe.json'), 'utf8')
  // Simulate a previous builder that omitted the cross-file plural index.
  const hash = contentHash(new Map([['oe', data]]), [], {})
  await writeFile(join(outputDirectory, 'manifest.json'), JSON.stringify({
    ...manifest, pluralFiles: {}, contentHash: hash,
  }))
  const corrected = await run({ file })
  expect(corrected.manifest.version).toBe('2026-12-23T09:15:30.001Z')
  expect(corrected.manifest.contentHash).toBe(manifest.contentHash)
  expect(await readFile(join(outputDirectory, '2026-12-23T091530.001Z/oe.json'), 'utf8')).toBe(data)
})

describe('noun relationships', () => {
  const form = (form: string, tag: string) => ({ form, tags: [tag] })
  const reference = (word: string, ...tags: string[]) => ({ tags: [...tags, 'form-of'], form_of: [{ word }] })

  it('resolves independent and referenced alternatives in either order without promoting ordinary forms', async () => {
    const source = [
      { ...noun('vendeur', 'm'), forms: [form('vendeurs', 'plural'), ...['vendeuse', 'venderesse', 'absente', 'vendeuses'].map(name => form(name, 'feminine'))] },
      { ...noun('vendeuse', 'f'), senses: [reference('vendeur', 'feminine', 'singular')] },
      { ...noun('venderesse', 'f'), forms: [form('venderesses', 'plural'), form('vendeur', 'masculine')] },
      { ...noun('vendeuses', 'f'), senses: [reference('vendeur', 'plural', 'feminine')] },
      { ...noun('isolée', 'f'), senses: [reference('vendeur', 'feminine')] },
      noun('journaliste', 'mf'),
    ]
    const { outputDirectory, manifest } = await run({ file: await extract('one.gz', source) })
    const { lexemes } = await readPublication(outputDirectory, 'fr')
    expect(lexemes).toMatchObject([
      { lemma: 'journaliste', gender: 'mf' },
      { lemma: 'venderesse', counterparts: ['fr:vendeur:noun:m'] },
      { lemma: 'vendeur', counterparts: ['fr:venderesse:noun:f', 'fr:vendeuse:noun:f'], forms: { pl: ['vendeurs'] } },
      { lemma: 'vendeuse', counterparts: ['fr:vendeur:noun:m'], forms: { pl: ['vendeuses'] } },
    ])
    expect(lexemes[0]).not.toHaveProperty('counterparts')
    expect(lines.join('\n')).toContain('vendeur → absente')
    const repeated = await run({ file: await extract('two.gz', source.reverse()) })
    expect(repeated.manifest.contentHash).toBe(manifest.contentHash)
    expect(repeated.manifest.version).toBe(manifest.version)
  })

  it('rejects a one-sided counterpart reference even when both IDs resolve', async () => {
    const pair = [
      { ...noun('artisan', 'm'), forms: [form('artisans', 'plural'), form('artisane', 'feminine')] },
      { ...noun('artisane', 'f'), senses: [reference('artisan', 'feminine')] },
    ]
    const { outputDirectory, manifest } = await run({ file: await extract('pair.gz', pair) })
    const path = join(outputDirectory, manifest.version.replace(/:/g, ''), 'ar.json')
    const words = JSON.parse(await readFile(path, 'utf8'))
    delete words[1].counterparts
    const text = JSON.stringify(words)
    await writeFile(path, text)
    manifest.files.ar = Buffer.byteLength(text)
    manifest.contentHash = contentHash(new Map([['ar', text]]), manifest.split, manifest.pluralFiles)
    await writeFile(join(outputDirectory, 'manifest.json'), JSON.stringify(manifest))
    await expect(readPublication(outputDirectory, 'fr')).rejects.toThrow('Invalid noun counterpart')
  })

  it('keeps an agent noun derived from a verb and excludes dative, gerund and unverified entries', async () => {
    const german = (word: string, sense: ReturnType<typeof reference>, plural: string) => ({
      lang_code: 'de', pos: 'noun', word, head_templates: [{ name: 'de-noun' }],
      senses: [sense], forms: [form(plural, 'plural')],
    })
    const source = [
      german('Lehrerin', reference('Lehrer', 'feminine'), 'Lehrerinnen'),
      { ...german('Lehrer', reference('lehren', 'agent', 'masculine'), 'Lehrer'), forms: [form('Lehrer', 'plural'), form('Lehrerin', 'feminine'), form('Lehrere', 'locative')] },
      german('Lehrern', reference('Lehrer', 'masculine', 'dative', 'plural'), 'Lehrern'),
      german('Lehren', reference('lehren', 'neuter', 'gerund'), 'Lehren'),
      { ...german('Leser', reference('lesen', 'agent', 'masculine'), 'Leser'), forms: [] },
    ]
    const file = await extract('de.gz', source)
    const { outputDirectory } = await run({ language: 'de', file })
    const warning = 'Inflected forms with no feature key: 1. Most common: noun: locative ×1'
    expect(lines).toContain(warning)
    lines = []
    await run({ language: 'de', file })
    expect(lines).toContain(warning)
    expect(lines).toContainEqual(expect.stringContaining('No content changes'))
    expect((await readPublication(outputDirectory, 'de')).lexemes).toMatchObject([
      { lemma: 'Lehrer', counterparts: ['de:Lehrerin:noun:f'], forms: { pl: ['Lehrer'] } },
      { lemma: 'Lehrerin', counterparts: ['de:Lehrer:noun:m'], forms: { pl: ['Lehrerinnen'] } },
    ])
  })
})
