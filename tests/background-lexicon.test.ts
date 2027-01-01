import 'fake-indexeddb/auto'
import { IDBFactory } from 'fake-indexeddb'
import { afterEach, expect, it, vi } from 'vitest'
import { createServices } from '../src/app/providers'
import type { IndexedDbStorage } from '../src/infra/storage/indexeddb'
import { addNotes, captureDecks } from '../src/modules/capture'
import { gradeCard, startSession } from '../src/modules/study'
import { captureNote, makeCaptureInput, makeDeckEvent, makeLexeme, makeNoteEvents } from './fixtures'

const old = '2026-10-01'
const current = '2027-04-01T10:20:30.000Z'
const oasis = makeLexeme({ forms: { pl: ['oasis'] } })

function manifest(version: string, files: Record<string, number> = { oa: 150 }) {
  return Response.json({
    ...(version.includes('T') && { sourceDate: old, contentHash: 'sha256:' + '0'.repeat(64) }),
    language: 'fr', version, source: 'test', licence: 'Wiktionary contributors ' + version,
    counts: { noun: Object.keys(files).length, verb: 0, adj: 0 }, files, split: [],
  })
}

async function setup() {
  const fetch = vi.fn<typeof globalThis.fetch>()
  vi.stubGlobal('fetch', fetch)
  vi.stubGlobal('indexedDB', new IDBFactory())
  vi.stubGlobal('navigator', { onLine: true })
  const services = await createServices()
  const storage = services.storage as IndexedDbStorage
  const background = services.lexicons!
  const idle = () => vi.waitFor(() => expect(background.busy).toBe(false))
  return { services, storage, store: storage.lexiconStore, background, fetch, idle }
}

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

it('finishes a deployment during lookup with the new manifest and no extra network calls', async () => {
  const { services, storage, store, background, fetch, idle } = await setup()
  try {
    fetch.mockResolvedValueOnce(manifest(old))
      .mockResolvedValueOnce(new Response(null, { status: 404 }))
      .mockResolvedValueOnce(manifest(current))
      .mockResolvedValueOnce(Response.json([oasis]))
    await storage.appendEvents([makeDeckEvent(), ...makeNoteEvents({ note: { targetText: 'oasis' } })])
    await idle()
    expect((await store.checks()).get('n')).toMatchObject({ version: current, candidateIds: [oasis.id], candidates: [oasis] })
    expect(background.statuses[0]).toMatchObject({ version: current, credit: 'Wiktionary contributors ' + current })
    expect(fetch).toHaveBeenCalledTimes(4)
  } finally {
    services.closeStorage?.()
  }
})

it('retains the saved version after a failed file read and shows changes on retry', async () => {
  const { services, storage, store, background, fetch, idle } = await setup()
  const reported = vi.spyOn(console, 'error').mockImplementation(() => {})
  try {
    await store.saveLexeme({ lexeme: makeLexeme({ forms: {} }), inLexicon: true, version: old })
    fetch.mockResolvedValueOnce(manifest(current))
      .mockResolvedValueOnce(new Response(null, { status: 500 }))
      .mockResolvedValueOnce(manifest(current))
      .mockResolvedValueOnce(Response.json([oasis]))
    await storage.appendEvent(makeDeckEvent())
    await idle()
    expect(background.statuses[0]).toMatchObject({ version: old, message: 'Could not check for updates.' })
    expect(reported).toHaveBeenCalledOnce()
    await background.check()
    expect(background.statuses[0]).toMatchObject({ version: current, message: expect.stringContaining('1 linked word changed') })
    expect(await store.savedLexemes()).toEqual([{ lexeme: oasis, inLexicon: true, version: current }])
  } finally {
    services.closeStorage?.()
  }
})

it('captures, imports and grades offline and checks pending notes at the next online start', async () => {
  const { services, store, fetch, idle } = await setup()
  vi.stubGlobal('navigator', { onLine: false })
  let time = Date.parse('2026-12-01T10:00:00Z')
  services.clock = { now: () => new Date(time++).toISOString() }
  try {
    await captureNote(makeCaptureInput({ targetText: "l’oasis" }), services)
    await addNotes([makeCaptureInput({ targetText: 'oasien' }), makeCaptureInput({ targetText: 'à la maison' })], services, { kind: 'existing', deck: (await captureDecks(services))[0]! })
    const cards = await startSession(services)
    await gradeCard(cards[0]!.id, 'good', services)
    await idle()
    expect((await services.storage.readEvents()).some(event => event.type === 'cardReviewed')).toBe(true)
    expect((await store.checks()).size).toBe(0)
    expect(fetch).not.toHaveBeenCalled()
  } finally {
    services.closeStorage?.()
  }
  vi.stubGlobal('navigator', { onLine: true })
  fetch.mockResolvedValueOnce(manifest(current)).mockResolvedValueOnce(Response.json([oasis]))
  const reopened = await createServices()
  try {
    await reopened.lexicons!.check()
    const storage = reopened.storage as IndexedDbStorage
    const checks = await storage.lexiconStore.checks()
    expect(checks.size).toBe(2)
    expect([...checks.values()].map(check => check.candidateIds)).toContainEqual([oasis.id])
    expect(fetch).toHaveBeenCalledTimes(2)
  } finally {
    reopened.closeStorage?.()
  }
})

it('rechecks edits, drops old candidates for phrases and links only once', async () => {
  const { services, storage, store, fetch, idle } = await setup()
  try {
    fetch.mockResolvedValueOnce(manifest(current)).mockResolvedValueOnce(Response.json([oasis]))
    const events = makeNoteEvents({ note: { targetText: 'oasis' } })
    await storage.appendEvents([makeDeckEvent(), ...events])
    await idle()
    expect((await store.checks()).get('n')?.candidateIds).toEqual([oasis.id])
    const original = events[0].note
    const phrase = { ...original, targetText: 'une oasis verte' }
    await storage.appendNoteEdit(original, phrase, 'edit-1', '2026-12-01T10:00:00.000Z')
    await idle()
    expect((await store.checks()).has('n')).toBe(false)
    await storage.appendNoteEdit(phrase, original, 'edit-2', '2026-12-01T10:00:01.000Z')
    await idle()
    expect((await store.checks()).get('n')?.candidateIds).toEqual([oasis.id])
    expect(fetch).toHaveBeenCalledTimes(2)
    expect((await storage.readEvents()).filter(event => event.type === 'noteLinked')).toHaveLength(1)
  } finally {
    services.closeStorage?.()
  }
})

it.each(['Check now', 'reopen', 'new version'])('reports earlier changes once for the same update via %s', async retry => {
  const { services, storage, store, background, fetch, idle } = await setup()
  vi.spyOn(console, 'error').mockImplementation(() => {})
  const book = makeLexeme({ lemma: 'livre', gender: 'm' })
  const files = { li: 120, oa: 150 }
  const next = retry === 'new version' ? '2027-04-01T10:20:30.001Z' : current
  let active = services
  try {
    await store.saveLexeme({ lexeme: { ...book, forms: {} }, version: old, inLexicon: true })
    await store.saveLexeme({ lexeme: oasis, version: old, inLexicon: true })
    fetch.mockResolvedValueOnce(manifest(current, files))
      .mockResolvedValueOnce(Response.json([book]))
      .mockResolvedValueOnce(new Response(null, { status: 500 }))
      .mockResolvedValueOnce(manifest(next, files))
    if (next !== current) fetch.mockResolvedValueOnce(Response.json([book]))
    fetch.mockResolvedValueOnce(Response.json([oasis])).mockResolvedValueOnce(manifest(next, files))
    await storage.appendEvent(makeDeckEvent())
    await idle()
    expect(background.statuses[0]?.message).toBe('Could not check for updates.')
    expect((await store.savedLexemes()).map(item => item.version)).toEqual([current, old])
    if (retry === 'reopen') {
      services.closeStorage?.()
      active = await createServices()
    }
    const checker = active.lexicons!
    await checker.check()
    expect(checker.statuses[0]).toMatchObject({
      version: next,
      message: next === current ? '1 linked word changed. 0 more notes can be linked.' : 'Up to date.',
    })
    await checker.check()
    expect(checker.statuses[0]?.message).toBe('Up to date.')
    expect(await active.storage.readSettings()).toEqual({})
  } finally {
    active.closeStorage?.()
  }
})

it('combines newly matched notes from both sides of a failed download', async () => {
  const { services, storage, store, background, fetch, idle } = await setup()
  vi.spyOn(console, 'error').mockImplementation(() => {})
  const book = makeLexeme({ lemma: 'livre', gender: 'm' })
  const files = { li: 120, oa: 150 }
  try {
    fetch.mockResolvedValueOnce(manifest(old, { zz: 100 }))
    await storage.appendEvents([
      makeDeckEvent(),
      ...makeNoteEvents({ note: { targetText: 'livre' } }),
      ...makeNoteEvents({
        note: { id: 'n2', targetText: 'oasis' }, card: { id: 'c2' }, noteEventId: '3', cardEventId: '4',
      }),
    ])
    await idle()
    expect([...await store.checks()].map(([, check]) => check.candidateIds)).toEqual([[], []])
    fetch.mockResolvedValueOnce(manifest(current, files))
      .mockResolvedValueOnce(Response.json([book]))
      .mockResolvedValueOnce(new Response(null, { status: 500 }))
      .mockResolvedValueOnce(manifest(current, files))
      .mockResolvedValueOnce(Response.json([oasis]))
    await background.check()
    expect(background.statuses[0]?.message).toBe('Could not check for updates.')
    expect((await store.checks()).get('n')?.candidates).toEqual([book])
    expect((await storage.readLibrary()).links.get('n')).toMatchObject({ lexemeId: book.id })
    await background.check()
    expect(background.statuses[0]?.message).toContain('2 notes linked.')
    expect((await storage.readEvents()).filter(event => event.type === 'noteLinked')).toHaveLength(2)
  } finally {
    services.closeStorage?.()
  }
})

it('uses current checks from older versions on reconnect and batches links exactly once', async () => {
  const window = new EventTarget()
  vi.stubGlobal('window', window)
  const { services, storage, store, background, fetch, idle } = await setup()
  try {
    vi.stubGlobal('navigator', { onLine: false })
    await storage.appendEvents([makeDeckEvent(), ...makeNoteEvents({ note: { targetText: 'oasis' } }),
      ...makeNoteEvents({ note: { id: 'm', targetText: 'oasis' }, card: { id: 'b' }, noteEventId: '3', cardEventId: '4' })])
    await idle()
    for (const id of ['n', 'm']) {
      await store.saveCheck(id, { cleanedText: { kind: 'word', lemma: 'oasis', hints: {} }, version: current,
        candidateIds: [oasis.id], candidates: [oasis] })
    }
    const write = vi.spyOn(store, 'linkBatch')
    vi.stubGlobal('navigator', { onLine: true })
    fetch.mockResolvedValueOnce(manifest(current)).mockResolvedValueOnce(manifest(current))
    window.dispatchEvent(new Event('online'))
    await idle()
    expect((await storage.readLibrary()).links.size).toBe(2)
    expect(background.statuses[0]?.message).toContain('2 notes linked')
    await background.check()
    expect(write).toHaveBeenCalledOnce()
    expect(write.mock.calls[0]![0]).toHaveLength(2)
    expect(fetch).toHaveBeenCalledTimes(2)
  } finally {
    services.closeStorage?.()
  }
})

it('links a cached segment offline even after a missing segment in the same pass', async () => {
  vi.stubGlobal('caches', { open: async () => ({
    keys: async () => [],
    match: async (url: string) => url.endsWith('manifest.json') ? manifest(old, { ma: 150, oa: 150 })
      : url.endsWith('/oa.json') ? Response.json([oasis]) : undefined,
  }) })
  const { services, storage, fetch, idle, store } = await setup()
  vi.stubGlobal('navigator', { onLine: false })
  try {
    await addNotes([makeCaptureInput({ targetText: 'maison' }), makeCaptureInput({ targetText: 'oasis' })], services, { kind: 'new', name: 'Travel' })
    await idle()
    const { notes, links } = await storage.readLibrary()
    expect(links.get(notes.find(item => item.targetText === 'oasis')!.id)).toMatchObject({ lexemeId: oasis.id })
    expect((await store.checks()).has(notes.find(item => item.targetText === 'maison')!.id)).toBe(false)
    expect(fetch).not.toHaveBeenCalled()
  } finally {
    services.closeStorage?.()
  }
})
