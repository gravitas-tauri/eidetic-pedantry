import { makeCard, makeDeckEvent, makeNote, makeReview } from './fixtures'
import 'fake-indexeddb/auto'
import { describe, expect, it, vi } from 'vitest'
import type { Event } from '../src/core/events'
import { createFsrsScheduler } from '../src/infra/scheduler/fsrs'
import { createIndexedDbStorage } from '../src/infra/storage/indexeddb'

const initialDeck = makeDeckEvent()
const scheduler = createFsrsScheduler()
const timestamp = '2026-01-01T12:00:00.000Z'
const note = makeNote()
const added: Event = { id: '1', schemaVersion: 1, timestamp, type: 'noteAdded', note }

describe('IndexedDB storage', () => {
  it('appends dependent batches atomically and isolates their inputs', async () => {
    const storage = await createIndexedDbStorage(scheduler, 'batch-atomic')
    try {
      const card: Event = { id: '2', schemaVersion: 1, timestamp, type: 'cardAdded', card: makeCard() }
      const batch = structuredClone([initialDeck, added, card])
      await storage.appendEvents([])
      const pending = storage.appendEvents(batch)
      if (batch[1]?.type === 'noteAdded') batch[1].note.tags.push('changed')
      await pending
      expect(await storage.readEvents()).toEqual([initialDeck, added, card])
      const valid: Event = { id: '3', schemaVersion: 1, timestamp, type: 'noteDeleted', noteId: 'n' }
      const invalid: Event = { id: '4', schemaVersion: 1, timestamp, type: 'noteDeleted', noteId: 'missing' }
      await expect(storage.appendEvents([valid, invalid])).rejects.toThrow()
      expect(await storage.readEvents()).toEqual([initialDeck, added, card])
      expect(await storage.readCards()).toEqual([{ ...card.card, schedulingState: scheduler.initialState(card.timestamp) }])
    } finally {
      storage.close()
    }
  })

  it('rolls back queued writes if a later add throws', async () => {
    const storage = await createIndexedDbStorage(scheduler, 'batch-write-failure')
    const original = IDBObjectStore.prototype.add
    let calls = 0
    const spy = vi.spyOn(IDBObjectStore.prototype, 'add').mockImplementation(function (this: IDBObjectStore, ...args) {
      if (++calls === 2) throw new Error('write failed')
      return original.apply(this, args)
    })
    try {
      const second: Event = { ...added, id: '2', note: { ...note, id: 'n2' } }
      await expect(storage.appendEvents([initialDeck, added, second])).rejects.toThrow('write failed')
      expect(await storage.readEvents()).toEqual([])
    } finally {
      spy.mockRestore()
      storage.close()
    }
  })

  it('serializes competing batches across connections without committing a losing prefix', async () => {
    const first = await createIndexedDbStorage(scheduler, 'concurrent-batches')
    const second = await createIndexedDbStorage(scheduler, 'concurrent-batches')
    try {
      const a: Event = { ...added, id: '2', note: { ...note, id: 'a' } }
      const b: Event = { ...added, id: '3', note: { ...note, id: 'b' } }
      const conflict: Event = { ...added, id: '4', note: { ...note, targetText: 'salut' } }
      await first.appendEvent(initialDeck)
      const batches = [[a, added], [b, conflict]]
      const results = await Promise.allSettled([first.appendEvents(batches[0]!), second.appendEvents(batches[1]!)])
      expect(results.filter(result => result.status === 'fulfilled')).toHaveLength(1)
      expect(results.filter(result => result.status === 'rejected')).toHaveLength(1)
      const winner = batches[results.findIndex(result => result.status === 'fulfilled')]
      expect(await first.readEvents()).toEqual([initialDeck, ...winner!])
      expect(await second.readEvents()).toEqual([initialDeck, ...winner!])
    } finally {
      first.close()
      second.close()
    }
  })

  it('persists isolated snapshots, settings and projections across reopen', async () => {
    const name = 'persistence'
    const storage = await createIndexedDbStorage(scheduler, name)
    expect(await storage.readEvents()).toEqual([])
    expect(await storage.readSettings()).toEqual({})
    const input = structuredClone(added)
    await storage.appendEvents([initialDeck, input])
    if (input.type === 'noteAdded') input.note.tags.push('mutated')
    await storage.writeSettings({ languages: ['fr'] })
    storage.close()
    const reopened = await createIndexedDbStorage(scheduler, name)
    expect(await reopened.readEvents()).toEqual([initialDeck, added])
    const notes = await reopened.readNotes()
    notes[0]!.tags.push('mutated')
    expect(await reopened.readNotes()).toEqual([note])
    expect(await reopened.readCards()).toEqual([])
    expect(await reopened.readSettings()).toEqual({ languages: ['fr'] })
    await reopened.writeSettings({ theme: 'dark' })
    expect(await reopened.readSettings()).toEqual({ theme: 'dark' })
    reopened.close()
  })

  it('serializes competing appends and aborts invalid events without data loss', async () => {
    const first = await createIndexedDbStorage(scheduler, 'concurrent')
    const second = await createIndexedDbStorage(scheduler, 'concurrent')
    await first.appendEvent(initialDeck)
    await Promise.all([first.appendEvent(added), second.appendEvent({ ...added, id: '2', note: { ...note, id: 'n2' } })])
    await expect(first.appendEvent({ ...added, timestamp: 'bad' })).rejects.toThrow()
    await expect(second.appendEvent({ id: '3', schemaVersion: 1, timestamp, type: 'noteDeleted', noteId: 'missing' })).rejects.toThrow()
    expect(await first.readEvents()).toHaveLength(3)
    expect(await second.readNotes()).toHaveLength(2)
    first.close()
    second.close()
  })

  it('accepts only one concurrent creation of the same note', async () => {
    const first = await createIndexedDbStorage(scheduler, 'concurrent-conflict')
    const second = await createIndexedDbStorage(scheduler, 'concurrent-conflict')
    try {
      await first.appendEvent(initialDeck)
      const events: Event[] = [added, { ...added, id: '2', note: { ...note, targetText: 'salut' } }]
      const results = await Promise.allSettled([first.appendEvent(events[0]!), second.appendEvent(events[1]!)])
      expect(results.filter(result => result.status === 'fulfilled')).toHaveLength(1)
      expect(results.filter(result => result.status === 'rejected')).toHaveLength(1)
      const rejected = results.find(result => result.status === 'rejected')
      expect(rejected?.reason).toMatchObject({ name: 'ReplayError', message: 'Note already exists', reason: 'noteExists' })
      const winner = events[results.findIndex(result => result.status === 'fulfilled')]
      expect(await first.readEvents()).toEqual([initialDeck, winner])
      expect(await second.readEvents()).toEqual([initialDeck, winner])
    } finally {
      first.close()
      second.close()
    }
  })

  it('replays card reviews and undo while retaining the complete log', async () => {
    const storage = await createIndexedDbStorage(scheduler, 'review-replay')
    const before = scheduler.initialState(timestamp)
    const reviewTime = '2026-01-02T12:00:00.000Z'
    const after = scheduler.review(before, 'good', reviewTime)
    await storage.appendEvents([initialDeck, added])
    await storage.appendEvent({ id: '2', schemaVersion: 1, timestamp, type: 'cardAdded', card: makeCard() })
    await storage.appendEvent({ id: '3', schemaVersion: 1, timestamp: reviewTime, type: 'cardReviewed', review: makeReview({ timestamp: reviewTime }) })
    expect((await storage.readCards())[0]?.schedulingState).toEqual(after)
    await storage.appendEvent({ id: '4', schemaVersion: 1, timestamp: '2026-01-03T12:00:00.000Z', type: 'reviewUndone', reviewEventId: '3' })
    expect((await storage.readCards())[0]?.schedulingState).toEqual(before)
    expect(await storage.readEvents()).toHaveLength(5)
    storage.close()
    await expect(storage.readEvents()).rejects.toThrow()
  })

  it('rejects databases created with a newer schema without changing them', async () => {
    const request = indexedDB.open('newer-schema', 5)
    const database = await new Promise<IDBDatabase>((resolve, reject) => {
      request.onupgradeneeded = () => request.result.createObjectStore('future')
      request.onsuccess = () => resolve(request.result)
      request.onerror = () => reject(request.error)
    })
    database.close()
    await expect(createIndexedDbStorage(scheduler, 'newer-schema')).rejects.toThrow()
    const check = indexedDB.open('newer-schema')
    const unchanged = await new Promise<IDBDatabase>((resolve, reject) => {
      check.onsuccess = () => resolve(check.result)
      check.onerror = () => reject(check.error)
    })
    expect(unchanged.version).toBe(5)
    expect(unchanged.objectStoreNames.contains('future')).toBe(true)
    unchanged.close()
  })
})
it('initialises defaults once across windows and preserves the current session on repeated initialisation', async () => {
  const first = await createIndexedDbStorage(scheduler, 'settings-install')
  const second = await createIndexedDbStorage(scheduler, 'settings-install')
  try {
    await Promise.all([first.initializeSettings(), second.initializeSettings()])
    const initial = await first.readSettingsHistory()
    expect(initial.records).toHaveLength(5)
    const value = { size: 25, minimumNew: 4 }
    await second.updateSetting({ key: 'studySession', value })
    await first.initializeSettings()
    const history = await first.readSettingsHistory()
    expect(history.records.slice(0, 5)).toEqual(initial.records)
    expect(history.records).toHaveLength(6)
    expect(await first.readSettings()).toEqual({ studySession: value })
  } finally {
    first.close()
    second.close()
  }
})
