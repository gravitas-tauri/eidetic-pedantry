import 'fake-indexeddb/auto'
import { describe, expect, it, vi } from 'vitest'
import type { Event } from '../src/core/events'
import type { Note } from '../src/core/model'
import { StaleNoteError } from '../src/core/storage'
import { createFsrsScheduler } from '../src/infra/scheduler/fsrs'
import { createIndexedDbStorage } from '../src/infra/storage/indexeddb'
import { createMemoryStorage } from '../src/infra/storage/memory'

const scheduler = createFsrsScheduler()
const time = '2026-01-01T12:00:00.000Z'
const note: Note = { id: 'n', schemaVersion: 1, front: 'bonjour', back: 'hello', languageCode: 'fr', tags: ['greeting'], context: 'a', source: 'b' }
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
      await first.appendEvent(added)
      const edit = { ...note, front: 'salut', tags: [...note.tags] }
      const pending = first.appendNoteEdit(note, edit, 'edit-a', time)
      edit.tags.push('mutated')
      const results = await Promise.allSettled([pending, second.appendNoteEdit(note, { ...note, back: 'hi' }, 'edit-b', time)])
      expect(results.map(result => result.status)).toEqual(['fulfilled', 'rejected'])
      expect(results[1]).toMatchObject({ reason: expect.any(StaleNoteError) })
      expect(await first.readNotes()).toEqual([{ ...note, front: 'salut' }])
      expect(await second.readEvents()).toEqual([added, { id: 'edit-a', schemaVersion: 1, timestamp: '2026-01-01T12:00:00.001Z', type: 'noteEdited', note: { ...note, front: 'salut' } }])
    } finally { close() }
  })

  it('compares all note properties canonically and rejects missing and deleted notes', async () => {
    const { first, close } = await setup()
    try {
      await expect(first.appendNoteEdit(note, note, 'x', time)).rejects.toBeInstanceOf(StaleNoteError)
      await first.appendEvent(added)
      for (const changed of [{ ...note, context: 'different' }, { ...note, source: undefined }, { ...note, tags: [] }, { ...note, languageCode: 'en' }, { ...note, schemaVersion: 2 }]) {
        await expect(first.appendNoteEdit(changed, note, 'x', time)).rejects.toBeInstanceOf(StaleNoteError)
      }
      const reordered = { tags: ['greeting'], source: 'b', context: 'a', languageCode: 'fr', back: 'hello', front: 'bonjour', schemaVersion: 1, id: 'n' }
      await first.appendNoteEdit(reordered, note, 'edit', time)
      const deleted: Event = { id: 'delete', schemaVersion: 1, timestamp: '2026-01-01T12:00:00.002Z', type: 'noteDeleted', noteId: 'n' }
      await first.appendEvent(deleted)
      await expect(first.appendNoteEdit(note, note, 'x', time)).rejects.toBeInstanceOf(StaleNoteError)
      expect(await first.readEvents()).toHaveLength(3)
    } finally { close() }
  })

  it('uses the maximum log timestamp and rejects invalid requests without writes', async () => {
    const { first, close } = await setup()
    try {
      await first.appendEvent(added)
      await expect(first.appendNoteEdit(note, { ...note, id: 'other' }, 'x', time)).rejects.toThrow()
      await expect(first.appendNoteEdit(note, note, '', time)).rejects.toThrow()
      await expect(first.appendNoteEdit(note, note, 'add', time)).rejects.toThrow()
      await expect(first.appendNoteEdit(note, note, 'x', 'bad')).rejects.toThrow()
      expect(await first.readEvents()).toEqual([added])
      await first.appendNoteEdit(note, { ...note, front: 'one' }, 'one', '2025-01-01T00:00:00.000Z')
      await first.appendNoteEdit({ ...note, front: 'one' }, { ...note, front: 'two' }, 'two', '2027-01-01T00:00:00.000Z')
      expect((await first.readEvents()).map(event => event.timestamp)).toEqual([time, '2026-01-01T12:00:00.001Z', '2027-01-01T00:00:00.000Z'])
    } finally { close() }
  })

  it('rejects timestamp overflow without writing', async () => {
    const { first, close } = await setup()
    try {
      const last = { ...added, timestamp: '9999-12-31T23:59:59.999Z' }
      await first.appendEvent(last)
      await expect(first.appendNoteEdit(note, note, 'x', time)).rejects.toThrow()
      expect(await first.readEvents()).toEqual([last])
    } finally { close() }
  })

  it('orders after unrelated events and preserves cards', async () => {
    const { first, close } = await setup()
    try {
      const card: Event = { id: 'card', schemaVersion: 1, timestamp: time, type: 'cardAdded', card: { id: 'c', schemaVersion: 1, noteId: 'n', deckId: 'default', type: 'recognition' } }
      const unrelated: Event = { id: 'other', schemaVersion: 1, timestamp: '2026-02-01T00:00:00.000Z', type: 'noteAdded', note: { ...note, id: 'other' } }
      await first.appendEvents([added, card, unrelated])
      await first.appendNoteEdit(note, { ...note, front: 'edited' }, 'edit', time)
      expect((await first.readEvents())[3]?.timestamp).toBe('2026-02-01T00:00:00.001Z')
      expect(await first.readCards()).toEqual([{ ...card.card, schedulingState: scheduler.initialState(card.timestamp) }])
    } finally { close() }
  })
})

it('aborts an IndexedDB note edit when the write fails', async () => {
  const storage = await createIndexedDbStorage(scheduler, 'note-edit-write-failure')
  try {
    await storage.appendEvent(added)
    const spy = vi.spyOn(IDBObjectStore.prototype, 'add').mockImplementation(() => { throw new Error('write failed') })
    try {
      await expect(storage.appendNoteEdit(note, { ...note, front: 'changed' }, 'edit', time)).rejects.toThrow('write failed')
    } finally { spy.mockRestore() }
    expect(await storage.readEvents()).toEqual([added])
  } finally { storage.close() }
})