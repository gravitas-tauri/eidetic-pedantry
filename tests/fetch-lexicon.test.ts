import { cleanFrench } from '../src/core/grammar/fr/clean'
import { describe, expect, it, vi } from 'vitest'
import { type LexiconManifest } from '../src/core/lexicon'
import { fetchLexicon } from '../src/infra/lexicon/fetchLexicon'
import { makeLexeme } from './fixtures'

function manifest(overrides: Partial<LexiconManifest> = {}): LexiconManifest {
  return {
    language: 'fr', version: '2026-10-01', source: 'test', licence: 'test',
    counts: { noun: 1, verb: 0, adj: 0 }, files: { oa: 150 }, split: [], ...overrides,
  }
}

function setup(...responses: unknown[]) {
  const fetch = vi.fn<typeof globalThis.fetch>(async () => {
    const next = responses.shift()
    if (next instanceof Response) return next
    return Response.json(next)
  })
  const online = vi.fn(() => true)
  const reportError = vi.fn()
  const lexicon = fetchLexicon({ baseUrl: '/app/', fetch, online, reportError })
  return { fetch, online, reportError, lexicon }
}

const oasis = makeLexeme({ forms: { pl: ['oasis'] } })
const missing = () => new Response(null, { status: 404 })

describe('device lexicon lookup', () => {
  it('shares reads, matches only the normalised lemma and ranks hints without excluding choices', async () => {
    const male = makeLexeme({ lemma: 'livre', gender: 'm' })
    const female = makeLexeme({ lemma: 'livre', gender: 'f' })
    const other = makeLexeme({ lemma: 'livraison' })
    const { fetch, lexicon } = setup(manifest({ files: { li: 300 } }), [female, male, other])
    const [first, second] = await Promise.all([
      lexicon.candidates('fr', cleanFrench('le LÍVRE')), lexicon.lexeme(other.id),
    ])
    expect(first).toEqual({ kind: 'ok', version: '2026-10-01', value: [male, female] })
    expect(second).toMatchObject({ value: other })
    expect(await lexicon.lexeme(female.id)).toMatchObject({ value: female })
    expect(fetch.mock.calls.map(([url]) => url)).toEqual([
      '/app/lexicon/fr/manifest.json', '/app/lexicon/fr/2026-10-01/li.json',
    ])
  })

  it('refetches the manifest once on 404 and recalculates the split path and version', async () => {
    const update = manifest({ version: '2027-04-01', split: ['oa'], files: { 'oa-s': 120 } })
    const { fetch, lexicon, reportError } = setup(manifest(), missing(), update, [oasis])
    expect(await lexicon.lexeme(oasis.id)).toEqual({ kind: 'ok', version: update.version, value: oasis })
    expect(fetch.mock.calls[3]?.[0]).toBe('/app/lexicon/fr/2027-04-01/oa-s.json')
    expect(fetch).toHaveBeenCalledTimes(4)
    expect(reportError).not.toHaveBeenCalled()
  })

  it('stops after the second 404', async () => {
    const { lexicon, fetch, reportError } = setup(manifest(), missing(), manifest(), missing())
    expect(await lexicon.lexeme(oasis.id)).toEqual({ kind: 'unavailable' })
    expect(fetch).toHaveBeenCalledTimes(4)
    expect(reportError).toHaveBeenCalledTimes(1)
  })

  it.each([
    ['500', new Response(null, { status: 500 })],
    ['invalid JSON', new Response('not JSON')],
    ['wrong file', [makeLexeme({ lemma: 'livre' })]],
    ['malformed entry', [{ ...oasis, forms: { pl: 'oasis' } }]],
    ['empty file', []],
  ] as const)('reports %s once and allows retry without treating the ID as removed', async (_, bad) => {
    const { lexicon, reportError } = setup(manifest(), bad, [oasis])
    expect(await lexicon.lexeme(oasis.id)).toEqual({ kind: 'unavailable' })
    expect(await lexicon.lexeme(oasis.id)).toMatchObject({ value: oasis })
    expect(reportError).toHaveBeenCalledTimes(1)
  })

  it('retains the last good manifest on failure and detects a removed ID after an update', async () => {
    const update = manifest({ version: '2027-04-01' })
    const { lexicon, reportError } = setup(manifest(), [oasis], manifest({ files: {} }), update, [makeLexeme({ lemma: 'oasien' })])
    await lexicon.lexeme(oasis.id)
    expect(await lexicon.manifest('fr')).toEqual({ kind: 'unavailable' })
    expect(await lexicon.lexeme(oasis.id)).toMatchObject({ value: oasis })
    expect(reportError).toHaveBeenCalledTimes(1)
    await lexicon.manifest('fr')
    expect(await lexicon.lexeme(oasis.id)).toEqual({ kind: 'ok', version: update.version, value: null })
  })

  it('skips absent prefixes, phrases, unsupported languages and offline reads', async () => {
    const { lexicon, fetch, online, reportError } = setup(manifest())
    expect(await lexicon.candidates('fr', cleanFrench('livre'))).toMatchObject({ value: [] })
    await lexicon.candidates('fr', cleanFrench('à la maison'))
    await lexicon.manifest('es')
    online.mockReturnValue(false)
    expect(await lexicon.manifest('fr')).toEqual({ kind: 'offline' })
    expect(await lexicon.lexeme(oasis.id)).toEqual({ kind: 'offline' })
    expect(fetch).toHaveBeenCalledTimes(1)
    expect(reportError).not.toHaveBeenCalled()
  })
})

it('prefers exact accents to grammatical hints without removing alternatives', async () => {
  const accented = makeLexeme({ lemma: 'café', gender: 'm' })
  const plain = makeLexeme({ lemma: 'cafe', gender: 'f' })
  const { lexicon } = setup(manifest({ files: { ca: 200 } }), [plain, accented])
  expect(await lexicon.candidates('fr', cleanFrench('la CAFE\u0301'))).toMatchObject({ value: [accented, plain] })
  expect(await lexicon.candidates('fr', cleanFrench('le cafe'))).toMatchObject({ value: [plain, accented] })
})

it('discards partial matches if another plural file cannot be loaded', async () => {
  const { lexicon } = setup(manifest({ files: { ai: 100, au: 100 }, pluralFiles: { aulx: ['ai'] } }),
    [makeLexeme({ lemma: 'aulx' })], new Response(null, { status: 500 }))
  expect(await lexicon.candidates('fr', cleanFrench('les aulx'))).toEqual({ kind: 'unavailable' })
})

it('switches immutable paths, evicts only older files and rejects stale manifests', async () => {
  const version = '2026-10-01T12:34:56.001Z'
  const updated = manifest({ version, sourceDate: '2026-10-01', contentHash: 'sha256:' + 'a'.repeat(64) })
  const corrected = makeLexeme({ forms: { pl: ['updated'] } })
  const queue = [manifest(), [oasis], updated, [corrected], manifest()]
  const fetch = vi.fn<typeof globalThis.fetch>(async () => Response.json(queue.shift()))
  const paths = ['fr/2026-10-01', 'fr/2026-10-01T123456.000Z', 'fr/2026-10-01T123456.001Z',
    'fr/2026-10-01T123456.002Z', 'de/2026-10-01']
  const requests = paths.map(path => new Request('https://example.org/app/lexicon/' + path + '/oa.json'))
  const remove = vi.fn()
  const cacheStorage = { open: async () => ({ keys: async () => requests, delete: remove }) } as unknown as CacheStorage
  const lexicon = fetchLexicon({ baseUrl: '/app/', fetch, online: () => true, reportError: vi.fn(), cacheStorage })
  expect(await lexicon.lexeme(oasis.id)).toMatchObject({ value: oasis })
  await lexicon.manifest('fr')
  expect(await lexicon.lexeme(oasis.id)).toMatchObject({ version, value: corrected })
  expect(fetch.mock.calls[3]![0]).toBe('/app/lexicon/fr/2026-10-01T123456.001Z/oa.json')
  expect(remove.mock.calls.map(([request]) => request)).toEqual(requests.slice(0, 2))
  expect(await lexicon.manifest('fr')).toEqual({ kind: 'unavailable' })
  expect(lexicon.currentManifest('fr')).toEqual(updated)
})

it('rejects invalid publication metadata', async () => {
  const valid = { version: '2026-10-01T00:00:00.000Z', sourceDate: '2026-10-01', contentHash: 'sha256:' + '0'.repeat(64) }
  for (const change of [{ version: '2026-02-30' }, { version: '2026-10-01T000000.000Z' },
    { sourceDate: '2026-02-29' }, { contentHash: 'bad' }, { contentHash: undefined }]) {
    const { lexicon } = setup(manifest({ ...valid, ...change }))
    expect(await lexicon.manifest('fr')).toEqual({ kind: 'unavailable' })
  }
})

it('uses a cached manifest and segments after an offline restart, rejecting incomplete plural lookups', async () => {
  const index = manifest({ files: { ai: 100, au: 100 }, pluralFiles: { aulx: ['ai'] } })
  const entry = makeLexeme({ lemma: 'aulx' })
  const fetch = vi.fn()
  const cacheStorage = { open: async () => ({
    match: async (url: string) => url.endsWith('manifest.json') ? Response.json(index)
      : url.endsWith('/2026-10-01/au.json') ? Response.json([entry]) : undefined,
    keys: async () => [],
  }) } as unknown as CacheStorage
  const lexicon = fetchLexicon({ baseUrl: '/app/', fetch, online: () => false, reportError: vi.fn(), cacheStorage })
  expect(await lexicon.candidates('fr', cleanFrench('aulx'))).toMatchObject({ value: [entry] })
  expect(await lexicon.candidates('fr', cleanFrench('les aulx'))).toEqual({ kind: 'offline' })
  expect(fetch).not.toHaveBeenCalled()
})
