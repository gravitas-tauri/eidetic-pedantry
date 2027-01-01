import 'fake-indexeddb/auto'
import { describe, expect, it, vi } from 'vitest'
import { addNote, addNotes, captureDecks, type CaptureServices } from '../src/modules/capture'
import { DeckConflict, StaleDeckError } from '../src/core/storage'
import { createFsrsScheduler } from '../src/infra/scheduler/fsrs'
import { createMemoryStorage } from '../src/infra/storage/memory'
import { createIndexedDbStorage } from '../src/infra/storage/indexeddb'
import { makeDeckEvent } from './fixtures'

const now = '2026-01-01T12:00:00.000Z'
const input = { targetText: ' bonjour ', meaning: ' hello ', baseLanguageCode: 'en', targetLanguageCode: 'fr', context: ' greeting ', source: ' book ' }

function setup() {
  const scheduler = createFsrsScheduler()
  let id = 0
  return { scheduler, storage: createMemoryStorage(scheduler), clock: { now: () => now }, ids: { generate: () => `id-${String(++id).padStart(3, '0')}` } }
}

const travel = { kind: 'new', name: ' Travel ' } as const
/** The only deck, as the next capture's destination. */
async function saved(services: CaptureServices) {
  const [deck] = await captureDecks(services)
  return { kind: 'existing', deck: deck! } as const
}

describe('capture', () => {
  it('creates independently scheduled recognition and production cards together', async () => {
    const services = setup()
    await addNote({ ...input, cardTypes: ['recognition', 'production'] }, services, travel)
    const cards = await services.storage.readCards()
    expect(cards.map(card => card.type)).toEqual(['recognition', 'production'])
    expect(new Set(cards.map(card => card.id)).size).toBe(2)
    expect(cards.map(card => services.scheduler.dueDate(card.schedulingState))).toEqual([now, now])
  })
  it('rejects capture against stale deck defaults without creating a note', async () => {
    const services = setup()
    await addNote(input, services, travel)
    const { deck } = await saved(services)
    await services.storage.appendDeckChange({ kind: 'defaults', expected: deck, cardTypes: ['production'] }, services.ids.generate(), now)
    const before = await services.storage.readEvents()
    await expect(addNote({ ...input, cardTypes: ['recognition'] }, services, { kind: 'existing', deck })).rejects.toThrow()
    expect(await services.storage.readEvents()).toEqual(before)
  })
  it('imports recognition cards despite a change to unused deck defaults', async () => {
    const services = setup()
    await addNote(input, services, travel)
    const { deck } = await saved(services)
    await services.storage.appendDeckChange({ kind: 'defaults', expected: deck, cardTypes: ['production'] }, services.ids.generate(), now)
    await addNotes([input], services, { kind: 'existing', deck })
    expect((await services.storage.readCards()).map(card => card.type)).toEqual(['recognition', 'recognition'])
  })
  it('imports 5,000 notes in one IndexedDB batch', async () => {
    const services = setup()
    const storage = await createIndexedDbStorage(services.scheduler, 'batch-capture-5000')
    try {
      const inputs = Array.from({ length: 5000 }, (_, index) => ({ ...input, targetText: `note ${index}` }))
      const started = performance.now()
      await addNotes(inputs, { ...services, storage }, travel)
      const elapsed = performance.now() - started
      expect(await storage.readNotes()).toHaveLength(5000)
      expect(await storage.readCards()).toHaveLength(5000)
      console.info(`5,000-note IndexedDB batch: ${Math.round(elapsed)} ms`)
    } finally { storage.close() }
  }, 30000)
  it('saves a batch in file order with tags in one append', async () => {
    const services = setup()
    const append = vi.spyOn(services.storage, 'appendEvents')
    await addNotes([{ ...input, tags: ['tag'] }, { ...input, targetText: 'second' }], services, travel)
    expect(append).toHaveBeenCalledOnce()
    for (const event of await services.storage.readEvents()) {
      if (event.type === 'cardAdded') expect(event.card).not.toHaveProperty('schedulingState')
    }
    expect((await services.storage.readCards()).map(card => services.scheduler.dueDate(card.schedulingState))).toEqual([now, now])
    expect((await services.storage.readNotes()).map(note => note.targetText)).toEqual(['bonjour', 'second'])
    expect((await services.storage.readNotes())[0]!.tags).toEqual(['tag'])
    expect(await services.storage.readCards()).toHaveLength(2)
    expect((await services.storage.readEvents()).map(event => event.type)).toEqual(['deckChanged', 'noteAdded', 'cardAdded', 'noteAdded', 'cardAdded'])
  })

  it('rejects a batch with invalid content without appending', async () => {
    const services = setup()
    await expect(addNotes([input, { ...input, meaning: ' ' }], services, travel)).rejects.toThrow('required')
    expect(await services.storage.readEvents()).toEqual([])
  })
  it('creates a named deck, a note and one initially due recognition card', async () => {
    const services = setup()
    await addNote(input, services, travel)
    const { deck } = await saved(services)
    expect(deck).toMatchObject({ name: 'Travel', targetLanguageCode: 'fr', baseLanguageCode: 'en' })
    expect(deck.id).toMatch(/^id-/)
    const [note] = await services.storage.readNotes()
    const [card] = await services.storage.readCards()
    expect(note).toMatchObject({ targetText: 'bonjour', meaning: 'hello', deckId: deck.id, context: 'greeting', source: 'book', tags: [] })
    expect(card).toMatchObject({ noteId: note!.id, type: 'recognition' })
    expect(services.scheduler.dueDate(card!.schedulingState)).toBe(now)
    expect((await services.storage.readEvents()).map(event => event.type)).toEqual(['deckChanged', 'noteAdded', 'cardAdded'])
    await addNote({ ...input, context: '', source: '' }, services, await saved(services))
    expect(await services.storage.readNotes()).toHaveLength(2)
    const second = (await services.storage.readCards())[1]!
    expect(services.scheduler.dueDate(second.schedulingState)).toBe('2026-01-01T12:00:00.001Z')
    expect(await services.storage.readCards()).toHaveLength(2)
  })

  it('rejects invalid input and a different language without writing', async () => {
    const services = setup()
    await expect(addNote({ ...input, targetText: ' ' }, services, travel)).rejects.toThrow('required')
    expect(await services.storage.readEvents()).toEqual([])
    await addNote(input, services, travel)
    const before = await services.storage.readEvents()
    await expect(addNote({ ...input, baseLanguageCode: 'en', targetLanguageCode: 'de' }, services, await saved(services))).rejects.toBeInstanceOf(DeckConflict)
    expect(await services.storage.readEvents()).toEqual(before)
  })

  it('keeps event IDs bounded and replayable during a prolonged clock rollback', async () => {
    const services = setup()
    await addNote(input, services, travel)
    services.clock.now = () => '2025-01-01T12:00:00.000Z'
    for (let i = 0; i < 30; i++) await addNote(input, services, await saved(services))

    const events = await services.storage.readEvents()
    expect(Math.max(...events.map(event => event.id.length))).toBeLessThanOrEqual(10)
    expect(await services.storage.readNotes()).toHaveLength(31)
    expect(await services.storage.readCards()).toHaveLength(31)
    expect(new Set(events.map(event => event.id)).size).toBe(events.length)
    expect(events[events.length - 1]!.timestamp).toBe('2026-01-01T12:00:00.030Z')
    services.clock.now = () => '2026-01-02T12:00:00.000Z'
    await addNote(input, services, await saved(services))
    expect((await services.storage.readEvents()).slice(-1)[0]!.timestamp).toBe('2026-01-02T12:00:00.000Z')
  })

  it('orders new captures after existing events with legacy chained IDs', async () => {
    const services = setup()
    await addNote(input, services, travel)
    const original = await services.storage.readEvents()
    const storage = createMemoryStorage(services.scheduler)
    await storage.appendEvents(original.map((event, index) => ({ ...event, id: `legacy${'~legacy'.repeat(index + 20)}` })))
    await addNote(input, { ...services, storage }, await saved({ ...services, storage }))
    const events = await storage.readEvents()
    expect(events.slice(3).every(event => event.id.length < 10)).toBe(true)
    expect(await storage.readCards()).toHaveLength(2)
  })

})

it('creates separate decks for first notes saved with different names', async () => {
  const services = setup()
  await Promise.all([addNote(input, services, travel), addNote({ ...input, targetLanguageCode: 'de' }, services, { kind: 'new', name: 'Default' })])
  const { decks, notes } = await services.storage.readLibrary()
  expect(decks).toMatchObject([{ name: 'Travel', targetLanguageCode: 'fr' }, { name: 'Default', targetLanguageCode: 'de' }])
  expect(new Set(decks.map(deck => deck.id)).size).toBe(2)
  expect(decks.map(deck => deck.id)).not.toContain('default')
  expect(notes.map(note => note.deckId)).toEqual(decks.map(deck => deck.id))
})

it('refuses a first deck name taken by another connection, then saves in that deck', async () => {
  const services = setup()
  const first = await createIndexedDbStorage(services.scheduler, 'name-race')
  const second = await createIndexedDbStorage(services.scheduler, 'name-race')
  try {
    await addNote(input, { ...services, storage: first }, travel)
    const events = await first.readEvents()
    const late = { ...services, storage: second }
    await expect(addNote({ ...input, targetText: 'salut' }, late, { kind: 'new', name: 'TRAVEL' })).rejects.toBeInstanceOf(StaleDeckError)
    expect(await first.readEvents()).toEqual(events)
    await expect(addNote({ ...input, baseLanguageCode: 'de' }, late, await saved(late))).rejects.toMatchObject({
      deck: { targetLanguageCode: 'fr', baseLanguageCode: 'en' },
    })
    await addNote({ ...input, targetText: 'salut' }, late, await saved(late))
    expect((await first.readEvents()).map(event => event.type)).toEqual(['deckChanged', 'noteAdded', 'cardAdded', 'noteAdded', 'cardAdded'])
  } finally {
    first.close()
    second.close()
  }
})

it('separates French grammar on capture and leaves other languages and prose alone', async () => {
  const services = setup()
  const targetText = 'les Touaregs (m./f. pl.)'
  await services.storage.appendEvent(makeDeckEvent())
  for (const text of [targetText, 'le désert (lieu)', 'les livres (m. pl. rare)', "l'artisan (m.) / l'artisane (f.)"]) {
    await addNote({ ...input, targetText: text }, services, await saved(services))
  }
  const [first, ...others] = await services.storage.readNotes()
  expect(first).toMatchObject({ targetText: 'les Touaregs', grammar: { pos: 'noun', gender: 'mf', number: 'pl' }, meaning: 'hello', context: 'greeting', source: 'book' })
  expect(others.map(note => note.targetText)).toEqual(['le désert (lieu)', 'les livres (m. pl. rare)', "l'artisan (m.) / l'artisane (f.)"])
  const german = setup()
  await addNote({ ...input, targetText, targetLanguageCode: 'de' }, german, travel)
  expect((await german.storage.readNotes())[0]?.targetText).toBe(targetText)
})
