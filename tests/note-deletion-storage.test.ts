import { initialDeck } from './deck-fixture'
import 'fake-indexeddb/auto'
import { describe, expect, it, vi } from 'vitest'
import { reduceEvents } from '../src/core/events'
import type { Event } from '../src/core/events'
import type { Note } from '../src/core/model'
import { StaleNoteError } from '../src/core/storage'
import { createFsrsScheduler } from '../src/infra/scheduler/fsrs'
import { createIndexedDbStorage } from '../src/infra/storage/indexeddb'
import { createMemoryStorage } from '../src/infra/storage/memory'

const scheduler = createFsrsScheduler()
const time = '2026-01-01T12:00:00.000Z'
const note: Note = { id: 'n', schemaVersion: 2, targetText: 'bonjour', meaning: 'hello', deckId: 'default', tags: ['greeting'], context: 'a', source: 'b' }
const added: Event = { id: 'add', schemaVersion: 1, timestamp: time, type: 'noteAdded', note }
let database = 0

describe.each(['memory', 'indexeddb'] as const)('%s note deletion storage', kind => {
  async function setup() {
    if (kind === 'memory') {
      const storage = createMemoryStorage(scheduler)
      return { first: storage, second: storage, close: () => {} }
    }
    const name = `note-deletion-${++database}`
    const first = await createIndexedDbStorage(scheduler, name)
    const second = await createIndexedDbStorage(scheduler, name)
    return { first, second, close: () => { first.close(); second.close() } }
  }

  it('compares the complete snapshot canonically and rejects missing or changed notes', async () => {
    const { first, close } = await setup()
    try {
      await expect(first.appendNoteDeletion(note, 'delete', time)).rejects.toBeInstanceOf(StaleNoteError)
      await first.appendEvents([initialDeck, added])
      for (const changed of [{ ...note, targetText: 'x' }, { ...note, meaning: 'x' }, { ...note, context: 'x' }, { ...note, source: undefined }, { ...note, tags: [] }, { ...note, deckId: 'other' }, { ...note, schemaVersion: 3 }]) {
        await expect(first.appendNoteDeletion(changed, 'delete', time)).rejects.toBeInstanceOf(StaleNoteError)
      }
      expect(await first.readEvents()).toEqual([initialDeck, added])
      const reordered = { tags: ['greeting'], source: 'b', context: 'a', deckId: 'default', meaning: 'hello', targetText: 'bonjour', schemaVersion: 2, id: 'n' }
      await first.appendNoteDeletion(reordered, 'delete', time)
      await expect(first.appendNoteDeletion(note, 'again', time)).rejects.toBeInstanceOf(StaleNoteError)
      expect(await first.readEvents()).toHaveLength(3)
    } finally { close() }
  })

  it('serializes competing deletions and edits and snapshots the expected note', async () => {
    const { first, second, close } = await setup()
    try {
      await first.appendEvents([initialDeck, added])
      const expected = structuredClone(note)
      const pending = first.appendNoteDeletion(expected, 'delete', time)
      expected.tags.push('mutated')
      const results = await Promise.allSettled([pending, second.appendNoteEdit(note, { ...note, targetText: 'salut' }, 'edit', time), second.appendNoteDeletion(note, 'delete2', time)])
      expect(results.map(result => result.status)).toEqual(['fulfilled', 'rejected', 'rejected'])
      expect(results[1]).toMatchObject({ reason: expect.any(StaleNoteError) })
      expect(results[2]).toMatchObject({ reason: expect.any(StaleNoteError) })
      expect(await second.readEvents()).toEqual([initialDeck, added, { id: 'delete', schemaVersion: 1, timestamp: '2026-01-01T12:00:00.001Z', type: 'noteDeleted', noteId: 'n' }])
    } finally { close() }
  })

  it('rejects deletion when a competing edit wins', async () => {
    const { first, second, close } = await setup()
    try {
      await first.appendEvents([initialDeck, added])
      const edited = { ...note, targetText: 'salut' }
      const results = await Promise.allSettled([first.appendNoteEdit(note, edited, 'edit', time), second.appendNoteDeletion(note, 'delete', time)])
      expect(results.map(result => result.status)).toEqual(['fulfilled', 'rejected'])
      expect(results[1]).toMatchObject({ reason: expect.any(StaleNoteError) })
      expect(await second.readNotes()).toEqual([edited])
      expect(await second.readEvents()).toHaveLength(3)
    } finally { close() }
  })

  it('rejects invalid metadata and overflow without writing', async () => {
    const { first, close } = await setup()
    try {
      await first.appendEvents([initialDeck, added])
      for (const [id, now] of [['', time], ['add', time], ['delete', 'bad'], ['delete', '2026-02-30T00:00:00.000Z']]) {
        await expect(first.appendNoteDeletion(note, id!, now!)).rejects.toThrow()
      }
      expect(await first.readEvents()).toEqual([initialDeck, added])
    } finally { close() }
    const other = await setup()
    try {
      const last = { ...added, timestamp: '9999-12-31T23:59:59.999Z' }
      await other.first.appendEvents([initialDeck, last])
      await expect(other.first.appendNoteDeletion(note, 'delete', time)).rejects.toThrow('Cannot advance event timestamp')
      expect(await other.first.readEvents()).toEqual([initialDeck, last])
    } finally { other.close() }
  })

  it('orders after unrelated events and retains review history while removing only matching cards', async () => {
    const { first, close } = await setup()
    try {
      const card: Event = { id: 'card', schemaVersion: 1, timestamp: '2026-01-01T12:00:00.001Z', type: 'cardAdded', card: { id: 'c', schemaVersion: 2, noteId: 'n', type: 'recognition' } }
      const reviewTime = '2026-01-02T12:00:00.000Z'
      const review: Event = { id: 'review', schemaVersion: 1, timestamp: reviewTime, type: 'cardReviewed', review: { id: 'r', schemaVersion: 1, cardId: 'c', timestamp: reviewTime, grade: 'good' } }
      const unrelated: Event = { id: 'other', schemaVersion: 1, timestamp: '2026-02-01T00:00:00.000Z', type: 'noteAdded', note: { ...note, id: 'other' } }
      const otherCard: Event = { id: 'other-card', schemaVersion: 1, timestamp: '2026-02-01T00:00:00.001Z', type: 'cardAdded', card: { ...card.card, id: 'other-card', noteId: 'other' } }
      const original = [initialDeck, added, card, review, unrelated, otherCard]
      await first.appendEvents(original)
      await first.appendNoteDeletion(note, 'delete', time)
      const events = await first.readEvents()
      expect(events).toEqual([...original, { id: 'delete', schemaVersion: 1, timestamp: '2026-02-01T00:00:00.002Z', type: 'noteDeleted', noteId: 'n' }])
      expect(await first.readNotes()).toEqual([unrelated.note])
      expect(await first.readCards()).toEqual([{ ...otherCard.card, schedulingState: scheduler.initialState(otherCard.timestamp) }])
      expect(reduceEvents(events, scheduler).reviews).toEqual([review.review])
    } finally { close() }
  })

  it('uses the supplied timestamp when it is later than the log', async () => {
    const { first, close } = await setup()
    try {
      await first.appendEvents([initialDeck, added])
      await first.appendNoteDeletion(note, 'delete', '2027-01-01T00:00:00.000Z')
      expect((await first.readEvents())[2]?.timestamp).toBe('2027-01-01T00:00:00.000Z')
    } finally { close() }
  })

  it('does not append when final replay validation fails', async () => {
    const { first, close } = await setup()
    try {
      const state = scheduler.initialState(time)
      const card: Event = { id: 'card', schemaVersion: 1, timestamp: '2026-01-01T12:00:00.001Z', type: 'cardAdded', card: { id: 'c', schemaVersion: 2, noteId: 'n', type: 'recognition' } }
      const reviewTime = '2026-01-02T12:00:00.000Z'
      const review: Event = { id: 'review', schemaVersion: 1, timestamp: reviewTime, type: 'cardReviewed', review: { id: 'r', schemaVersion: 1, cardId: 'c', timestamp: reviewTime, grade: 'good' } }
      const original = [initialDeck, added, card, review]
      await first.appendEvents(original)
      const spy = vi.spyOn(scheduler, 'review').mockImplementationOnce(() => state).mockImplementationOnce(() => { throw new Error('replay failed') })
      try {
        await expect(first.appendNoteDeletion(note, 'delete', time)).rejects.toThrow('replay failed')
      } finally { spy.mockRestore() }
      expect(await first.readEvents()).toEqual(original)
      expect(await first.readNotes()).toEqual([note])
    } finally { close() }
  })
})

it('aborts an IndexedDB deletion when the write fails', async () => {
  const storage = await createIndexedDbStorage(scheduler, 'note-deletion-write-failure')
  try {
    await storage.appendEvents([initialDeck, added])
    const spy = vi.spyOn(IDBObjectStore.prototype, 'add').mockImplementation(() => { throw new Error('write failed') })
    try {
      await expect(storage.appendNoteDeletion(note, 'delete', time)).rejects.toThrow('write failed')
    } finally { spy.mockRestore() }
    expect(await storage.readEvents()).toEqual([initialDeck, added])
    expect(await storage.readNotes()).toEqual([note])
  } finally { storage.close() }
})