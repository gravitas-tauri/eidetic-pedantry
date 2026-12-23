import 'fake-indexeddb/auto'
import { describe, expect, it, vi } from 'vitest'
import { makeDeckEvent, makeLexeme, makeNote, makeNoteEvents } from './fixtures'
import type { LexiconCheck } from '../src/core/ports/LexiconStore'
import { createIndexedDbStorage } from '../src/infra/storage/indexeddb'
import { createFsrsScheduler } from '../src/infra/scheduler/fsrs'
import { fetchLexicon } from '../src/infra/lexicon/fetchLexicon'
import { refreshLexicon } from '../src/modules/lexicon'

const scheduler = createFsrsScheduler()
const old = '2026-10-01'
const version = '2026-10-01T00:00:00.000Z'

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
        language: 'fr', version, sourceDate: old, contentHash: 'sha256:' + '1'.repeat(64), source: 'test', licence: 'test', counts: { noun: 2, adj: 0, verb: 0 },
        split: [], files: { li: 200, oa: 200 },
      }))
      .mockResolvedValueOnce(Response.json([updated]))
      .mockResolvedValueOnce(new Response(null, { status: 500 }))
      .mockResolvedValueOnce(Response.json([other]))
    const lexicon = fetchLexicon({ baseUrl: '/', online: () => true, fetch, reportError })
    const note = makeNote({ targetText: 'livre' })
    const run = () => refreshLexicon('fr', version, [note], lexicon, store)
    try {
      const events = [makeDeckEvent(), ...makeNoteEvents({ note })]
      await storage.appendEvents(events)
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
      const edited = { ...note, targetText: 'le livre' }
      await storage.appendNoteEdit(note, edited, 'edit', '2026-02-01T00:00:00.000Z')
      const before = await storage.readEvents()
      await refreshLexicon('fr', version, [edited], lexicon, store)
      expect(candidates).toHaveBeenCalledOnce()
      expect((await store.checks()).get(note.id)?.cleanedText.hints.gender).toBe('m')
      expect(await storage.readEvents()).toEqual(before)
      expect(await storage.readSettings()).toEqual({})
    } finally {
      storage.close()
    }
  })
})

it('rejects late same-version checks after another window edits or deletes the note', async () => {
  const first = await createIndexedDbStorage(scheduler, 'lexicon-race')
  const second = await createIndexedDbStorage(scheduler, 'lexicon-race')
  try {
    const note = makeNote({ targetText: 'livre' })
    await first.appendEvents([makeDeckEvent(), ...makeNoteEvents({ note })])
    const book: LexiconCheck = {
      version, cleanedText: { kind: 'word', lemma: 'livre', hints: {} }, candidateIds: ['fr:livre:noun:m'],
    }
    const oasis: LexiconCheck = {
      version, cleanedText: { kind: 'word', lemma: 'oasis', hints: {} }, candidateIds: ['fr:oasis:noun:f'],
    }
    expect(await first.lexiconStore.saveCheck(note.id, book)).toBe(true)
    const edited = { ...note, targetText: 'oasis' }
    await second.appendNoteEdit(note, edited, 'edit', '2026-02-01T00:00:00.000Z')
    expect(await second.lexiconStore.saveCheck(note.id, oasis)).toBe(true)
    expect(await first.lexiconStore.saveCheck(note.id, book)).toBe(false)
    expect((await second.lexiconStore.checks()).get(note.id)).toEqual(oasis)

    await first.lexiconStore.discardCheck(note.id, oasis)
    expect((await second.lexiconStore.checks()).get(note.id)).toEqual(oasis)
    await second.appendNoteDeletion(edited, 'delete', '2026-02-02T00:00:00.000Z')
    expect(await first.lexiconStore.saveCheck(note.id, oasis)).toBe(false)
  } finally {
    first.close()
    second.close()
  }
})
