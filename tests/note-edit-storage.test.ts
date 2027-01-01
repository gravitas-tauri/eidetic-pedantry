import { makeCard, makeDeckEvent, makeNote } from './fixtures'
import 'fake-indexeddb/auto'
import { describe, expect, it, vi } from 'vitest'
import type { Event } from '../src/core/events'
import { StaleNoteError } from '../src/core/storage'
import { createFsrsScheduler } from '../src/infra/scheduler/fsrs'
import { createIndexedDbStorage } from '../src/infra/storage/indexeddb'
import { createMemoryStorage } from '../src/infra/storage/memory'
import { addNote } from '../src/modules/capture'

const initialDeck = makeDeckEvent()
const scheduler = createFsrsScheduler()
const time = '2026-01-01T12:00:00.000Z'
const note = makeNote({ tags: ['greeting'], context: 'a', source: 'b' })
const added: Event = { id: 'add', schemaVersion: 1, timestamp: time, type: 'noteAdded', note }
let database = 0

describe.each(['memory', 'indexeddb'] as const)('%s note edit storage', kind => {
  async function setup() {
    if (kind === 'memory') {
      const storage = createMemoryStorage(scheduler)
      return { first: storage, second: storage, close: () => {} }
    }
    const name = `note-edit-${++database}`
    const first = await createIndexedDbStorage(scheduler, name)
    const second = await createIndexedDbStorage(scheduler, name)
    return { first, second, close: () => { first.close(); second.close() } }
  }

  it('serializes competing edits and snapshots inputs', async () => {
    const { first, second, close } = await setup()
    try {
      await first.appendEvents([initialDeck, added])
      const edit = { ...note, targetText: 'salut', tags: [...note.tags] }
      const pending = first.appendNoteEdit(note, edit, 'edit-a', time)
      edit.tags.push('mutated')
      const results = await Promise.allSettled([pending, second.appendNoteEdit(note, { ...note, meaning: 'hi' }, 'edit-b', time)])
      expect(results.map(result => result.status)).toEqual(['fulfilled', 'rejected'])
      expect(results[1]).toMatchObject({ reason: expect.any(StaleNoteError) })
      expect(await first.readNotes()).toEqual([{ ...note, targetText: 'salut' }])
      expect(await second.readEvents()).toEqual([initialDeck, added, { id: 'edit-a', schemaVersion: 2, reportedAt: time, parentIds: ['add'], timestamp: '2026-01-01T12:00:00.001Z', type: 'noteEdited', note: { ...note, targetText: 'salut' } }])
    } finally { close() }
  })

  it('records every identical edit that a later edit and deletion follow', async () => {
    const { first, second, close } = await setup()
    try {
      const same = { ...note, targetText: 'salut' }
      const edited = (id: string, timestamp: string): Event => ({ id, schemaVersion: 2, timestamp, reportedAt: timestamp, parentIds: ['add'], type: 'noteEdited', note: same })
      await first.appendEvents([initialDeck, added, edited('phone', '2026-01-01T12:00:00.001Z'), edited('laptop', '2026-01-01T12:00:00.002Z')])
      const changed = { ...same, meaning: 'hi' }
      await first.appendNoteEdit(same, changed, 'later', time)
      await second.appendNoteDeletion(changed, 'gone', time)
      expect((await first.readEvents()).slice(4)).toMatchObject([
        { id: 'later', type: 'noteEdited', parentIds: ['phone', 'laptop'] },
        { id: 'gone', type: 'noteDeleted', parentIds: ['later'] },
      ])
    } finally { close() }
  })

  it('compares all note properties canonically and rejects missing and deleted notes', async () => {
    const { first, close } = await setup()
    try {
      await expect(first.appendNoteEdit(note, note, 'x', time)).rejects.toBeInstanceOf(StaleNoteError)
      await first.appendEvents([initialDeck, added])
      for (const changed of [{ ...note, context: 'different' }, { ...note, source: undefined }, { ...note, tags: [] }, { ...note, deckId: 'other' }, { ...note, schemaVersion: 3 }]) {
        await expect(first.appendNoteEdit(changed, note, 'x', time)).rejects.toBeInstanceOf(StaleNoteError)
      }
      const reordered = { tags: ['greeting'], source: 'b', context: 'a', deckId: 'default', meaning: 'hello', targetText: 'bonjour', schemaVersion: 2, id: 'n' }
      await first.appendNoteEdit(reordered, note, 'edit', time)
      const deleted: Event = { id: 'delete', schemaVersion: 1, timestamp: '2026-01-01T12:00:00.002Z', type: 'noteDeleted', noteId: 'n' }
      await first.appendEvent(deleted)
      await expect(first.appendNoteEdit(note, note, 'x', time)).rejects.toBeInstanceOf(StaleNoteError)
      expect(await first.readEvents()).toHaveLength(4)
    } finally { close() }
  })

  it('uses the maximum log timestamp and rejects invalid requests without writes', async () => {
    const { first, close } = await setup()
    try {
      await first.appendEvents([initialDeck, added])
      await expect(first.appendNoteEdit(note, { ...note, id: 'other' }, 'x', time)).rejects.toThrow()
      await expect(first.appendNoteEdit(note, note, '', time)).rejects.toThrow()
      await expect(first.appendNoteEdit(note, note, 'add', time)).rejects.toThrow()
      await expect(first.appendNoteEdit(note, note, 'x', 'bad')).rejects.toThrow()
      expect(await first.readEvents()).toEqual([initialDeck, added])
      await first.appendNoteEdit(note, { ...note, targetText: 'one' }, 'one', '2025-01-01T00:00:00.000Z')
      await first.appendNoteEdit({ ...note, targetText: 'one' }, { ...note, targetText: 'two' }, 'two', '2027-01-01T00:00:00.000Z')
      expect((await first.readEvents()).map(event => event.timestamp)).toEqual([initialDeck.timestamp, time, '2026-01-01T12:00:00.001Z', '2027-01-01T00:00:00.000Z'])
    } finally { close() }
  })

  it('rejects timestamp overflow without writing', async () => {
    const { first, close } = await setup()
    try {
      const last = { ...added, timestamp: '9999-12-31T23:59:59.999Z' }
      await first.appendEvents([initialDeck, last])
      await expect(first.appendNoteEdit(note, note, 'x', time)).rejects.toThrow()
      expect(await first.readEvents()).toEqual([initialDeck, last])
    } finally { close() }
  })

  it('orders after unrelated events and preserves cards', async () => {
    const { first, close } = await setup()
    try {
      const card: Event = { id: 'card', schemaVersion: 1, timestamp: time, type: 'cardAdded', card: makeCard() }
      const unrelated: Event = { id: 'other', schemaVersion: 1, timestamp: '2026-02-01T00:00:00.000Z', type: 'noteAdded', note: { ...note, id: 'other' } }
      await first.appendEvents([initialDeck, added, card, unrelated])
      await first.appendNoteEdit(note, { ...note, targetText: 'edited' }, 'edit', time)
      expect((await first.readEvents())[4]?.timestamp).toBe('2026-02-01T00:00:00.001Z')
      expect(await first.readCards()).toEqual([{ ...card.card, schedulingState: scheduler.initialState(card.timestamp) }])
    } finally { close() }
  })

  it('creates, suspends and resumes the same card and rejects stale choices', async () => {
    const { first, second, close } = await setup()
    try {
      await first.appendEvents([initialDeck, added])
      const create = [{ type: 'production' as const, cards: [], enabled: true, newCardId: 'production', eventId: 'card-event' }]
      const results = await Promise.allSettled([
        first.appendNoteCardEdit(note, note, 'edit-one', time, create),
        second.appendNoteCardEdit(note, { ...note, meaning: 'stale' }, 'edit-two', time, create),
      ])
      expect(results.map(result => result.status)).toEqual(['fulfilled', 'rejected'])
      expect(results[1]).toMatchObject({ reason: expect.any(StaleNoteError) })
      const original = (await first.readCards())[0]!
      await first.appendNoteCardEdit(note, note, 'disable', time, [{ type: 'production', cards: [{ id: 'production', visibility: undefined }], enabled: false }])
      expect((await first.readSettings())['cardVisibility:production']).toBe('suspended')
      const before = await first.readEvents()
      await expect(second.appendNoteCardEdit(note, { ...note, meaning: 'wrong' }, 'stale', time, [{ type: 'production', cards: [{ id: 'production', visibility: undefined }], enabled: false }])).rejects.toBeInstanceOf(StaleNoteError)
      expect(await first.readEvents()).toEqual(before)
      await first.appendNoteCardEdit(note, note, 'resume', time, [{ type: 'production', cards: [{ id: 'production', visibility: 'suspended' }], enabled: true }])
      expect(await first.readCards()).toEqual([original])
      expect((await first.readSettings())['cardVisibility:production']).toBe('active')
    } finally { close() }
  })

  it('rejects capture against stale deck defaults without writing', async () => {
    const { first, second, close } = await setup()
    try {
      await first.appendEvent(initialDeck)
      const deck = (await first.readLibrary()).decks[0]!
      await second.appendDeckChange({ kind: 'defaults', expected: deck, cardTypes: ['recognition', 'production'] }, 'defaults', time)
      const before = await first.readEvents()
      let id = 0
      const services = { storage: first, scheduler, clock: { now: () => time }, ids: { generate: () => `capture-${++id}` } }
      await expect(addNote({ targetLanguageCode: deck.targetLanguageCode, baseLanguageCode: deck.baseLanguageCode, targetText: 'bonjour', meaning: 'hello', context: '', source: '' }, services, { kind: 'existing', deck })).rejects.toThrow()
      expect(await first.readEvents()).toEqual(before)
    } finally { close() }
  })
})

it('aborts an IndexedDB note edit when the write fails', async () => {
  const storage = await createIndexedDbStorage(scheduler, 'note-edit-write-failure')
  try {
    await storage.appendEvents([initialDeck, added])
    const spy = vi.spyOn(IDBObjectStore.prototype, 'add').mockImplementation(() => { throw new Error('write failed') })
    try {
      await expect(storage.appendNoteEdit(note, { ...note, targetText: 'changed' }, 'edit', time)).rejects.toThrow('write failed')
    } finally { spy.mockRestore() }
    expect(await storage.readEvents()).toEqual([initialDeck, added])
  } finally { storage.close() }
})

it('rolls back note and visibility when an IndexedDB settings write fails', async () => {
  const storage = await createIndexedDbStorage(scheduler, 'note-card-edit-write-failure')
  try {
    const card: Event = { id: 'card', schemaVersion: 1, timestamp: time, type: 'cardAdded', card: makeCard() }
    await storage.appendEvents([initialDeck, added, card])
    const before = await storage.readEvents()
    const settings = await storage.readSettings()
    const spy = vi.spyOn(IDBObjectStore.prototype, 'put').mockImplementation(() => { throw new Error('write failed') })
    try {
      await expect(storage.appendNoteCardEdit(note, { ...note, meaning: 'changed' }, 'edit', time, [{ type: 'recognition', cards: [{ id: card.card.id, visibility: undefined }], enabled: false }])).rejects.toThrow('write failed')
    } finally { spy.mockRestore() }
    expect(await storage.readEvents()).toEqual(before)
    expect(await storage.readSettings()).toEqual(settings)
  } finally { storage.close() }
})