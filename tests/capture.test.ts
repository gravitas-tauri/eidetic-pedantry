import { describe, expect, it } from 'vitest'
import { addNote, defaultLanguage } from '../src/modules/capture'
import { DEFAULT_DECK_ID } from '../src/core/model'
import { createFsrsScheduler } from '../src/infra/scheduler/fsrs'
import { createMemoryStorage } from '../src/infra/storage/memory'

const now = '2026-01-01T12:00:00.000Z'
const input = { front: ' bonjour ', back: ' hello ', languageCode: 'fr', context: ' greeting ', source: ' book ' }

function setup() {
  const scheduler = createFsrsScheduler()
  let id = 0
  return { scheduler, storage: createMemoryStorage(scheduler), clock: { now: () => now }, ids: { generate: () => `id-${String(++id).padStart(3, '0')}` } }
}

describe('capture', () => {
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

  it('rejects a conflicting first language even when captures race', async () => {
    const services = setup()
    const results = await Promise.allSettled([addNote(input, services), addNote({ ...input, languageCode: 'de' }, services)])
    expect(results.filter(result => result.status === 'fulfilled')).toHaveLength(1)
    expect(await services.storage.readNotes()).toHaveLength(1)
    expect(await services.storage.readCards()).toHaveLength(1)
  })
})