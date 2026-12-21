import 'fake-indexeddb/auto'
import { describe, expect, it, vi } from 'vitest'
import { makeDeckEvent, makeLexeme, makeNote, makeNoteEvents } from './fixtures'
import { createIndexedDbStorage } from '../src/infra/storage/indexeddb'
import { createFsrsScheduler } from '../src/infra/scheduler/fsrs'
import { fetchLexicon } from '../src/infra/lexicon/fetchLexicon'
import { refreshLexicon } from '../src/modules/lexicon'

const scheduler = createFsrsScheduler()
const old = '2026-10-01'
const version = '2027-04-01'

describe('local lexicon data', () => {
  it('upgrades a version 1 database without changing the log or settings', async () => {
    const name = 'lexicon-upgrade'
    const events = [makeDeckEvent(), ...makeNoteEvents()]
    const settings = { dailyNewLimit: 12 }
    await new Promise<void>((resolve, reject) => {
      const request = indexedDB.open(name, 1)
      request.onupgradeneeded = () => {
        const log = request.result.createObjectStore('events', { autoIncrement: true })
        for (const event of events) log.add(event)
        request.result.createObjectStore('settings').put(settings, 'current')
      }
      request.onerror = () => reject(request.error)
      request.onsuccess = () => { request.result.close(); resolve() }
    })
    const storage = await createIndexedDbStorage(scheduler, name)
    try {
      expect(await storage.readEvents()).toEqual(events)
      expect(await storage.readSettings()).toEqual(settings)
      expect(await storage.lexiconStore.savedLexemes()).toEqual([])
      expect(await storage.lexiconStore.checks()).toEqual(new Map())
    } finally {
      storage.close()
    }
  })

  it('resumes a partial refresh, retains removed words and rechecks unmatched notes', async () => {
    const storage = await createIndexedDbStorage(scheduler, 'lexicon-partial')
    const store = storage.lexiconStore
    const book = makeLexeme({ lemma: 'livre', gender: 'm', forms: {} })
    const updated = makeLexeme({ lemma: 'livre', gender: 'm' })
    const oasis = makeLexeme()
    const other = makeLexeme({ lemma: 'oasien' })
    const reportError = vi.fn()
    const fetch = vi.fn<typeof globalThis.fetch>()
      .mockResolvedValueOnce(Response.json({
        language: 'fr', version, source: 'test', licence: 'test', counts: { noun: 2, adj: 0, verb: 0 },
        split: [], files: { li: 200, oa: 200 },
      }))
      .mockResolvedValueOnce(Response.json([updated]))
      .mockResolvedValueOnce(new Response(null, { status: 500 }))
      .mockResolvedValueOnce(Response.json([other]))
    const lexicon = fetchLexicon({ baseUrl: '/', online: () => true, fetch, reportError })
    const note = makeNote({ targetText: 'livre' })
    const run = () => refreshLexicon('fr', version, [note], lexicon, store)
    try {
      for (const lexeme of [book, oasis]) await store.saveLexeme({ lexeme, version: old, inLexicon: true })
      await store.saveCheck(note.id, {
        version: old, cleanedText: { kind: 'word', lemma: 'livre', hints: {} }, candidateIds: [],
      })
      expect(await run()).toEqual({ complete: false, changed: 1, newlyMatched: 0 })
      expect(reportError).toHaveBeenCalledOnce()
      expect(await store.savedLexemes()).toEqual([
        { lexeme: updated, version, inLexicon: true }, { lexeme: oasis, version: old, inLexicon: true },
      ])
      expect(await run()).toEqual({ complete: true, changed: 1, newlyMatched: 1 })
      expect(await store.saveLexeme({ lexeme: book, version: old, inLexicon: true })).toBe(false)
      expect(await store.savedLexemes()).toEqual([
        { lexeme: updated, version, inLexicon: true }, { lexeme: oasis, version, inLexicon: false },
      ])
      expect((await store.checks()).get(note.id)).toMatchObject({ version, candidateIds: [book.id] })
      const candidates = vi.spyOn(lexicon, 'candidates')
      await run()
      expect(candidates).not.toHaveBeenCalled()
      await refreshLexicon('fr', version, [makeNote({ targetText: 'le livre' })], lexicon, store)
      expect(candidates).toHaveBeenCalledOnce()
      expect(await storage.readEvents()).toEqual([])
      expect(await storage.readSettings()).toEqual({})
    } finally {
      storage.close()
    }
  })
})
