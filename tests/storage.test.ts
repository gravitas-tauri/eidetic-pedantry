import { initialDeck } from './deck-fixture'
import { describe, expect, it } from 'vitest'
import type { Event } from '../src/core/events'
import type { Note } from '../src/core/model'
import { createFsrsScheduler } from '../src/infra/scheduler/fsrs'
import { createMemoryStorage } from '../src/infra/storage/memory'

const timestamp = '2026-01-01T12:00:00.000Z'
const scheduler = createFsrsScheduler()
const note: Note = { id: 'n', schemaVersion: 2, targetText: 'bonjour', meaning: 'hello', deckId: 'default', tags: [] }
const added: Event = { id: '1', schemaVersion: 1, timestamp, type: 'noteAdded', note }
const cardAdded: Event = { id: '2', schemaVersion: 1, timestamp, type: 'cardAdded', card: { id: 'c', schemaVersion: 2, noteId: 'n', type: 'recognition' } }

describe('memory storage', () => {
  it('rejects derived cards and review snapshots before writing', async () => {
    const storage = createMemoryStorage(scheduler)
    const schedulingState = scheduler.initialState(timestamp)
    const card = { ...cardAdded.card, schedulingState }
    await expect(storage.appendEvents([initialDeck, added, { ...cardAdded, card }])).rejects.toThrow('Scheduling state')
    for (const field of ['stateBefore', 'stateAfter']) {
      const review = { id: 'r', schemaVersion: 1, cardId: card.id, timestamp, grade: 'good' as const, [field]: schedulingState }
      const event: Event = { id: '3', schemaVersion: 1, timestamp, type: 'cardReviewed', review }
      await expect(storage.appendEvents([initialDeck, added, cardAdded, event])).rejects.toThrow('Scheduling state')
    }
    expect(await storage.readEvents()).toEqual([])
  })

  it('appends dependent batches atomically and isolates their inputs', async () => {
    const storage = createMemoryStorage(scheduler)
    const batch = structuredClone([initialDeck, added, cardAdded])
    await storage.appendEvents([])
    await storage.appendEvents(batch)
    if (batch[1]?.type === 'noteAdded') batch[1].note.tags.push('changed')
    expect(await storage.readEvents()).toEqual([initialDeck, added, cardAdded])
    const valid: Event = { id: '3', schemaVersion: 1, timestamp, type: 'noteDeleted', noteId: 'n' }
    const invalid: Event = { id: '4', schemaVersion: 1, timestamp, type: 'noteDeleted', noteId: 'missing' }
    await expect(storage.appendEvents([valid, invalid])).rejects.toThrow()
    expect(await storage.readEvents()).toEqual([initialDeck, added, cardAdded])
    expect(await storage.readCards()).toEqual([{ ...cardAdded.card, schedulingState: scheduler.initialState(cardAdded.timestamp) }])
  })

  it('serializes competing batches without committing the losing prefix', async () => {
    const storage = createMemoryStorage(scheduler)
    const other: Event = { ...added, id: '3', note: { ...note, targetText: 'salut' } }
    const extra: Event = { ...added, id: '4', note: { ...note, id: 'extra' } }
    const results = await Promise.allSettled([
      storage.appendEvents([initialDeck, added, cardAdded]),
      storage.appendEvents([extra, other]),
    ])
    expect(results.map(result => result.status)).toEqual(['fulfilled', 'rejected'])
    expect(await storage.readEvents()).toEqual([initialDeck, added, cardAdded])
  })

  it('stores events and derives notes and cards without sharing mutable data', async () => {
    const storage = createMemoryStorage(scheduler)
    expect(await storage.readEvents()).toEqual([])
    expect(await storage.readNotes()).toEqual([])
    expect(await storage.readCards()).toEqual([])
    const input = structuredClone(added)
    await storage.appendEvents([initialDeck, input])
    await storage.appendEvent(cardAdded)
    if (input.type === 'noteAdded') input.note.tags.push('changed')
    const notes = await storage.readNotes()
    notes[0]!.tags.push('changed')
    const events = await storage.readEvents()
    if (events[0]?.type === 'noteAdded') events[0].note.tags.push('changed')
    expect(await storage.readEvents()).toEqual([initialDeck, added, cardAdded])
    expect(await storage.readNotes()).toEqual([note])
    expect(await storage.readCards()).toEqual([{ ...cardAdded.card, schedulingState: scheduler.initialState(cardAdded.timestamp) }])
  })

  it('rejects invalid appends atomically and preserves the log', async () => {
    const storage = createMemoryStorage(scheduler)
    await storage.appendEvents([initialDeck, added])
    await expect(storage.appendEvent({ ...added, timestamp: '2026-01-02T12:00:00.000Z' })).rejects.toThrow('Conflicting event ID')
    await expect(storage.appendEvent({ id: '3', schemaVersion: 1, timestamp, type: 'noteDeleted', noteId: 'missing' })).rejects.toThrow()
    expect(await storage.readEvents()).toEqual([initialDeck, added])
    expect(await storage.readNotes()).toEqual([note])
  })

  it('replays reviews and undo, retaining history after deletion', async () => {
    const storage = createMemoryStorage(scheduler)
    const reviewTime = '2026-01-02T12:00:00.000Z'
    const before = scheduler.initialState(timestamp)
    const after = scheduler.review(before, 'good', reviewTime)
    const review: Event = { id: '3', schemaVersion: 1, timestamp: reviewTime, type: 'cardReviewed', review: { id: 'r', schemaVersion: 1, cardId: 'c', timestamp: reviewTime, grade: 'good' } }
    const undo: Event = { id: '4', schemaVersion: 1, timestamp: '2026-01-03T12:00:00.000Z', type: 'reviewUndone', reviewEventId: '3' }
    const deleted: Event = { id: '5', schemaVersion: 1, timestamp: '2026-01-04T12:00:00.000Z', type: 'noteDeleted', noteId: 'n' }
    await storage.appendEvents([initialDeck, added])
    await storage.appendEvent(cardAdded)
    await storage.appendEvent(review)
    expect((await storage.readCards())[0]?.schedulingState).toEqual(after)
    await storage.appendEvent(undo)
    expect((await storage.readCards())[0]?.schedulingState).toEqual(before)
    await storage.appendEvent(deleted)
    expect(await storage.readCards()).toEqual([])
    expect(await storage.readNotes()).toEqual([])
    expect(await storage.readEvents()).toEqual([initialDeck, added, cardAdded, review, undo, deleted])
  })

  it('replaces settings independently and isolates instances and snapshots', async () => {
    const storage = createMemoryStorage(scheduler)
    const other = createMemoryStorage(scheduler)
    expect(await storage.readSettings()).toEqual({})
    const settings = { languages: ['fr'], limits: { newCards: 10 } }
    await storage.writeSettings(settings)
    settings.languages.push('en')
    const snapshot = await storage.readSettings()
    expect(snapshot).toEqual({ languages: ['fr'], limits: { newCards: 10 } })
    await storage.writeSettings({ theme: 'dark' })
    expect(await storage.readSettings()).toEqual({ theme: 'dark' })
    expect(await other.readSettings()).toEqual({})
    expect(await other.readEvents()).toEqual([])
  })
})