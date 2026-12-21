import 'fake-indexeddb/auto'
import { IDBFactory } from 'fake-indexeddb'
import { afterEach, expect, it, vi } from 'vitest'
import { createServices } from '../src/app/providers'
import type { IndexedDbStorage } from '../src/infra/storage/indexeddb'
import { addNote, addNotes } from '../src/modules/capture'
import { gradeCard, startSession } from '../src/modules/study'
import { makeCaptureInput, makeDeckEvent, makeLexeme, makeNoteEvents } from './fixtures'

const old = '2026-10-01'
const current = '2027-04-01'
const oasis = makeLexeme({ forms: { pl: ['oasis'] } })

function manifest(version: string) {
  return Response.json({
    language: 'fr', version, source: 'test', licence: 'Wiktionary contributors ' + version,
    counts: { noun: 1, verb: 0, adj: 0 }, files: { oa: 150 }, split: [],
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
    expect((await store.checks()).get('n')).toMatchObject({ version: current, candidateIds: [oasis.id] })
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
    await addNote(makeCaptureInput({ targetText: "l’oasis" }), services)
    await addNotes([makeCaptureInput({ targetText: 'oasien' }), makeCaptureInput({ targetText: 'à la maison' })], services)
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

it('rechecks edits, drops old candidates for phrases and leaves the event log alone', async () => {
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
    expect(await storage.readEvents()).toHaveLength(5)
  } finally {
    services.closeStorage?.()
  }
})
