import 'fake-indexeddb/auto'
import { describe, expect, it } from 'vitest'
import type { Event } from '../src/core/events'
import { createFsrsScheduler } from '../src/infra/scheduler/fsrs'
import { createIndexedDbStorage } from '../src/infra/storage/indexeddb'

const scheduler = createFsrsScheduler()
const timestamp = '2026-01-01T12:00:00.000Z'
const note = { id: 'n', schemaVersion: 1 as const, front: 'bonjour', back: 'hello', languageCode: 'fr', tags: [] as string[] }
const added: Event = { id: '1', schemaVersion: 1, timestamp, type: 'noteAdded', note }

describe('IndexedDB storage', () => {
  it('persists isolated snapshots, settings and projections across reopen', async () => {
    const name = 'persistence'
    const storage = await createIndexedDbStorage(scheduler, name)
    expect(await storage.readEvents()).toEqual([])
    expect(await storage.readSettings()).toEqual({})
    const input = structuredClone(added)
    await storage.appendEvent(input)
    if (input.type === 'noteAdded') input.note.tags.push('mutated')
    await storage.writeSettings({ languages: ['fr'] })
    storage.close()
    const reopened = await createIndexedDbStorage(scheduler, name)
    expect(await reopened.readEvents()).toEqual([added])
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
    await Promise.all([first.appendEvent(added), second.appendEvent({ ...added, id: '2', note: { ...note, id: 'n2' } })])
    await expect(first.appendEvent({ ...added, timestamp: 'bad' })).rejects.toThrow()
    await expect(second.appendEvent({ id: '3', schemaVersion: 1, timestamp, type: 'noteDeleted', noteId: 'missing' })).rejects.toThrow()
    expect(await first.readEvents()).toHaveLength(2)
    expect(await second.readNotes()).toHaveLength(2)
    first.close()
    second.close()
  })

  it('accepts only one concurrent creation of the same note', async () => {
    const first = await createIndexedDbStorage(scheduler, 'concurrent-conflict')
    const second = await createIndexedDbStorage(scheduler, 'concurrent-conflict')
    try {
      const events: Event[] = [added, { ...added, id: '2', note: { ...note, front: 'salut' } }]
      const results = await Promise.allSettled([first.appendEvent(events[0]!), second.appendEvent(events[1]!)])
      expect(results.filter(result => result.status === 'fulfilled')).toHaveLength(1)
      expect(results.filter(result => result.status === 'rejected')).toHaveLength(1)
      const rejected = results.find(result => result.status === 'rejected')
      expect(rejected?.reason).toEqual(new Error('Note already exists'))
      const winner = events[results.findIndex(result => result.status === 'fulfilled')]
      expect(await first.readEvents()).toEqual([winner])
      expect(await second.readEvents()).toEqual([winner])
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
    await storage.appendEvent(added)
    await storage.appendEvent({ id: '2', schemaVersion: 1, timestamp, type: 'cardAdded', card: { id: 'c', schemaVersion: 1, noteId: 'n', deckId: 'default', type: 'recognition', schedulingState: before } })
    await storage.appendEvent({ id: '3', schemaVersion: 1, timestamp: reviewTime, type: 'cardReviewed', review: { id: 'r', schemaVersion: 1, cardId: 'c', timestamp: reviewTime, grade: 'good', stateBefore: before, stateAfter: after } })
    expect((await storage.readCards())[0]?.schedulingState).toEqual(after)
    await storage.appendEvent({ id: '4', schemaVersion: 1, timestamp: '2026-01-03T12:00:00.000Z', type: 'reviewUndone', reviewEventId: '3' })
    expect((await storage.readCards())[0]?.schedulingState).toEqual(before)
    expect(await storage.readEvents()).toHaveLength(4)
    storage.close()
    await expect(storage.readEvents()).rejects.toThrow()
  })

  it('rejects databases created with a newer schema without changing them', async () => {
    const request = indexedDB.open('newer-schema', 2)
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
    expect(unchanged.version).toBe(2)
    expect(unchanged.objectStoreNames.contains('future')).toBe(true)
    unchanged.close()
  })
})