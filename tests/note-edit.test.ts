import { makeDeckEvent, makeNote, makeNoteEvents } from './fixtures'
import { describe, expect, it, vi } from 'vitest'
import { reduceEvents } from '../src/core/events'
import { StaleDeckError, StaleNoteError } from '../src/core/storage'
import { createFsrsScheduler } from '../src/infra/scheduler/fsrs'
import { createMemoryStorage } from '../src/infra/storage/memory'
import { deleteNote, loadNote, saveNote } from '../src/modules/note-edit'
import { gradeCard } from '../src/modules/study'

const time = '2026-01-01T12:00:00.000Z'
const note = makeNote({ tags: ['greeting'], context: 'old', source: 'book' })
const input = { targetText: 'bonjour', meaning: 'hello', context: 'old', source: 'book' }

async function setup() {
  const scheduler = createFsrsScheduler()
  const storage = createMemoryStorage(scheduler)
  const services = { storage, clock: { now: vi.fn(() => '2026-01-02T12:00:00.000Z') }, ids: { generate: vi.fn(() => 'edit') } }
  await storage.appendEvents([
    makeDeckEvent(),
    ...makeNoteEvents({ note, timestamp: time, noteEventId: 'add', cardEventId: 'card' }),
  ])
  return { scheduler, storage, services }
}

describe('note editing', () => {
  it('deletes using the injected id and clock and propagates stale and storage failures', async () => {
    const { storage, services } = await setup()
    const original = (await loadNote('n', services))!.note
    const append = vi.spyOn(storage, 'appendNoteDeletion')
    const failure = new Error('disk')
    append.mockRejectedValueOnce(failure)
    await expect(deleteNote(original, services)).rejects.toBe(failure)
    expect(await storage.readNotes()).toEqual([note])
    await deleteNote(original, services)
    expect(append).toHaveBeenLastCalledWith(note, 'edit', '2026-01-02T12:00:00.000Z')
    const events = await storage.readEvents()
    expect(events[events.length - 1]).toMatchObject({ type: 'noteDeleted', id: 'edit', noteId: 'n' })
    expect(await storage.readCards()).toEqual([])
    await expect(deleteNote(original, services)).rejects.toBeInstanceOf(StaleNoteError)
    expect(original).toEqual(note)
  })
  it('loads a detached immutable snapshot and reports missing notes', async () => {
    const { services } = await setup()
    expect(await loadNote('missing', services)).toBeNull()
    const original = (await loadNote('n', services))!.note
    expect(original).toEqual(note)
    expect(Object.isFrozen(original)).toBe(true)
    expect(Object.isFrozen(original.tags)).toBe(true)
    expect(original.tags).not.toBe(note.tags)
  })

  it('rejects missing and incompatible destinations without saving tags', async () => {
    const { storage, services } = await setup()
    await storage.appendEvents([makeDeckEvent({ id: 'other', targetLanguageCode: 'de' }, 'other')])
    const original = (await loadNote('n', services))!.note
    const before = await storage.readEvents()
    for (const deckId of ['missing', 'other']) {
      await expect(saveNote(original, { ...input, deckId, tagText: '' }, services)).rejects.toBeInstanceOf(StaleDeckError)
    }
    expect(await storage.readEvents()).toEqual(before)
  })

  it('normalizes each editable field and preserves cards, review history and scheduling', async () => {
    const { scheduler, storage, services } = await setup()
    await storage.appendEvents([makeDeckEvent({ id: 'travel', name: 'Travel' }, 'travel')])
    await gradeCard('c', 'good', { ...services, scheduler, ids: { generate: () => 'review' } })
    const before = reduceEvents(await storage.readEvents(), scheduler)
    const original = (await loadNote('n', services))!.note
    const saved = await saveNote(original, { deckId: 'travel', tagText: ' day one \n\nday one\na,b', targetText: ' salut ', meaning: ' hi ', context: '  ', source: ' new source ' }, services)
    expect(saved).toEqual({ ...note, deckId: 'travel', tags: ['day one', 'a,b'], targetText: 'salut', meaning: 'hi', context: undefined, source: 'new source' })
    expect('context' in saved).toBe(false)
    expect(original).toEqual(note)
    const events = await storage.readEvents()
    const after = reduceEvents(events, scheduler)
    expect(after.notes).toEqual([saved])
    expect(after.cards).toEqual(before.cards)
    expect(after.reviews).toEqual(before.reviews)
    expect(events[events.length - 1]).toMatchObject({ type: 'noteEdited', note: saved })
    expect(Object.isFrozen(saved)).toBe(true)
  })

  it('does not write or consume dependencies for unchanged or invalid input', async () => {
    const { storage, services } = await setup()
    const original = (await loadNote('n', services))!.note
    expect(await saveNote(original, { targetText: ' bonjour ', meaning: ' hello ', context: ' old ', source: ' book ' }, services)).toBe(original)
    for (const invalid of [{ ...input, targetText: '  ' }, { ...input, meaning: '\n' }]) {
      await expect(saveNote(original, invalid, services)).rejects.toThrow('Target text and meaning are required')
    }
    expect(await storage.readEvents()).toHaveLength(3)
    expect(services.ids.generate).not.toHaveBeenCalled()
    expect(services.clock.now).not.toHaveBeenCalled()
  })

  it('preserves unknown note properties and removes empty optional fields', async () => {
    const { storage, services } = await setup()
    const extended = { ...note, context: '', extra: { values: ['keep'] } }
    await storage.appendNoteEdit(note, extended, 'other', time)
    const original = (await loadNote('n', services))!.note
    const saved = await saveNote(original, { ...input, context: '', source: ' ' }, services)
    expect(saved).toEqual({ id: 'n', schemaVersion: 2, targetText: 'bonjour', meaning: 'hello', deckId: 'default', tags: ['greeting'], extra: { values: ['keep'] } })
    expect(await storage.readNotes()).toEqual([saved])
  })

  it('propagates stale edits, deletion, read failures and write failures without losing the baseline', async () => {
    const { storage, services } = await setup()
    const original = (await loadNote('n', services))!.note
    await storage.appendNoteEdit(structuredClone(note), { ...note, meaning: 'new' }, 'other', time)
    await expect(saveNote(original, { ...input, targetText: 'salut' }, services)).rejects.toBeInstanceOf(StaleNoteError)
    expect(original).toEqual(note)
    const latest = (await loadNote('n', services))!.note
    const failure = new Error('disk failed')
    const write = vi.spyOn(storage, 'appendNoteEdit').mockRejectedValueOnce(failure)
    await expect(saveNote(latest, { ...input, meaning: 'new', targetText: 'salut' }, services)).rejects.toBe(failure)
    write.mockRestore()
    await saveNote(latest, { ...input, meaning: 'new', targetText: 'salut' }, services)
    await storage.appendEvent({ id: 'delete', schemaVersion: 1, timestamp: '2026-01-03T00:00:00.000Z', type: 'noteDeleted', noteId: 'n' })
    await expect(saveNote(latest, { ...input, targetText: 'again' }, services)).rejects.toBeInstanceOf(StaleNoteError)
    vi.spyOn(storage, 'readLibrary').mockRejectedValueOnce(failure)
    await expect(loadNote('n', services)).rejects.toBe(failure)
  })
})