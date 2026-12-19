import 'fake-indexeddb/auto'
import { describe, expect, it, vi } from 'vitest'
import { addNote, addNotes, defaultLanguage } from '../src/modules/capture'
import { DEFAULT_DECK_ID } from '../src/core/model'
import { createFsrsScheduler } from '../src/infra/scheduler/fsrs'
import { createMemoryStorage } from '../src/infra/storage/memory'
import { createIndexedDbStorage } from '../src/infra/storage/indexeddb'

const now = '2026-01-01T12:00:00.000Z'
const input = { front: ' bonjour ', back: ' hello ', languageCode: 'fr', context: ' greeting ', source: ' book ' }

function setup() {
  const scheduler = createFsrsScheduler()
  let id = 0
  return { scheduler, storage: createMemoryStorage(scheduler), clock: { now: () => now }, ids: { generate: () => `id-${String(++id).padStart(3, '0')}` } }
}

describe('capture', () => {
  it('imports 5,000 notes in one IndexedDB batch', async () => {
    const services = setup()
    const storage = await createIndexedDbStorage(services.scheduler, 'batch-capture-5000')
    try {
      const inputs = Array.from({ length: 5000 }, (_, index) => ({ ...input, front: `note ${index}` }))
      const started = performance.now()
      await addNotes(inputs, { ...services, storage })
      const elapsed = performance.now() - started
      expect(await storage.readNotes()).toHaveLength(5000)
      expect(await storage.readCards()).toHaveLength(5000)
      console.info(`5,000-note IndexedDB batch: ${Math.round(elapsed)} ms`)
    } finally { storage.close() }
  }, 30000)
  it('rejects a competing deck language across IndexedDB connections without a partial batch', async () => {
    const services = setup()
    const first = await createIndexedDbStorage(services.scheduler, 'batch-capture-concurrency')
    const second = await createIndexedDbStorage(services.scheduler, 'batch-capture-concurrency')
    try {
      const results = await Promise.allSettled([
        addNotes([input, { ...input, front: 'first' }], { ...services, storage: first }),
        addNotes([{ ...input, languageCode: 'de' }, { ...input, front: 'second', languageCode: 'de' }], { ...services, storage: second }),
      ])
      expect(results.filter(result => result.status === 'fulfilled')).toHaveLength(1)
      expect(await first.readNotes()).toHaveLength(2)
      expect(await first.readCards()).toHaveLength(2)
      expect(await first.readEvents()).toHaveLength(5)
    } finally {
      first.close()
      second.close()
    }
  })
  it('saves a batch in file order with tags in one append', async () => {
    const services = setup()
    const append = vi.spyOn(services.storage, 'appendEvents')
    await addNotes([{ ...input, tags: ['tag'] }, { ...input, front: 'second' }], services)
    expect(append).toHaveBeenCalledOnce()
    for (const event of await services.storage.readEvents()) {
      if (event.type === 'cardAdded') expect(event.card).not.toHaveProperty('schedulingState')
    }
    expect((await services.storage.readCards()).map(card => services.scheduler.dueDate(card.schedulingState))).toEqual([now, now])
    expect((await services.storage.readNotes()).map(note => note.front)).toEqual(['bonjour', 'second'])
    expect((await services.storage.readNotes())[0]!.tags).toEqual(['tag'])
    expect(await services.storage.readCards()).toHaveLength(2)
    expect((await services.storage.readEvents()).map(event => event.type)).toEqual(['deckChanged', 'noteAdded', 'cardAdded', 'noteAdded', 'cardAdded'])
  })

  it('rejects a batch with invalid content without appending', async () => {
    const services = setup()
    await expect(addNotes([input, { ...input, back: ' ' }], services)).rejects.toThrow('required')
    expect(await services.storage.readEvents()).toEqual([])
  })
  it('creates a default deck, a note and one initially due recognition card', async () => {
    const services = setup()
    expect(await defaultLanguage(services)).toBeNull()
    await addNote(input, services)
    expect(await defaultLanguage(services)).toBe('fr')
    const [note] = await services.storage.readNotes()
    const [card] = await services.storage.readCards()
    expect(note).toMatchObject({ front: 'bonjour', back: 'hello', languageCode: 'fr', context: 'greeting', source: 'book', tags: [] })
    expect(card).toMatchObject({ noteId: note!.id, deckId: DEFAULT_DECK_ID, type: 'recognition' })
    expect(services.scheduler.dueDate(card!.schedulingState)).toBe(now)
    expect((await services.storage.readEvents()).map(event => event.type)).toEqual(['deckChanged', 'noteAdded', 'cardAdded'])
    await addNote({ ...input, context: '', source: '' }, services)
    expect(await services.storage.readNotes()).toHaveLength(2)
    const second = (await services.storage.readCards())[1]!
    expect(services.scheduler.dueDate(second.schedulingState)).toBe('2026-01-01T12:00:00.001Z')
    expect(await services.storage.readCards()).toHaveLength(2)
  })

  it('rejects invalid input and a different language without writing', async () => {
    const services = setup()
    await expect(addNote({ ...input, front: ' ' }, services)).rejects.toThrow('required')
    expect(await services.storage.readEvents()).toEqual([])
    await addNote(input, services)
    const before = await services.storage.readEvents()
    await expect(addNote({ ...input, languageCode: 'de' }, services)).rejects.toThrow('Language')
    expect(await services.storage.readEvents()).toEqual(before)
  })

  it('keeps event IDs bounded and replayable during a prolonged clock rollback', async () => {
    const services = setup()
    await addNote(input, services)
    services.clock.now = () => '2025-01-01T12:00:00.000Z'
    for (let i = 0; i < 30; i++) await addNote(input, services)

    const events = await services.storage.readEvents()
    expect(Math.max(...events.map(event => event.id.length))).toBeLessThanOrEqual(10)
    expect(await services.storage.readNotes()).toHaveLength(31)
    expect(await services.storage.readCards()).toHaveLength(31)
    expect(new Set(events.map(event => event.id)).size).toBe(events.length)
    expect(events[events.length - 1]!.timestamp).toBe('2026-01-01T12:00:00.030Z')
    services.clock.now = () => '2026-01-02T12:00:00.000Z'
    await addNote(input, services)
    expect((await services.storage.readEvents()).slice(-1)[0]!.timestamp).toBe('2026-01-02T12:00:00.000Z')
  })

  it('orders new captures after existing events with legacy chained IDs', async () => {
    const services = setup()
    await addNote(input, services)
    const original = await services.storage.readEvents()
    const storage = createMemoryStorage(services.scheduler)
    await storage.appendEvents(original.map((event, index) => ({ ...event, id: `legacy${'~legacy'.repeat(index + 20)}` })))
    await addNote(input, { ...services, storage })
    const events = await storage.readEvents()
    expect(events.slice(3).every(event => event.id.length < 10)).toBe(true)
    expect(await storage.readCards()).toHaveLength(2)
  })

  it('rejects a conflicting first language even when captures race', async () => {
    const services = setup()
    const results = await Promise.allSettled([addNote(input, services), addNote({ ...input, languageCode: 'de' }, services)])
    expect(results.filter(result => result.status === 'fulfilled')).toHaveLength(1)
    expect(await services.storage.readNotes()).toHaveLength(1)
    expect(await services.storage.readCards()).toHaveLength(1)
  })
})