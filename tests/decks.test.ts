import 'fake-indexeddb/auto'
import { expect, it } from 'vitest'
import { reduceEvents } from '../src/core/events'
import { StaleDeckError } from '../src/core/storage'
import { createIndexedDbStorage } from '../src/infra/storage/indexeddb'
import { createMemoryStorage } from '../src/infra/storage/memory'
import { readJsonBackup, writeJsonBackup } from '../src/infra/importExport/json'
import { createFsrsScheduler } from '../src/infra/scheduler/fsrs'
import { addNote, addNotes } from '../src/modules/capture'
import { makeCaptureInput, makeDeck, makeDeckEvent, makeNoteEvents } from './fixtures'

const scheduler = createFsrsScheduler()
const travel = makeDeck({ id: 'travel', name: 'Travel' })
const now = '2026-04-01T00:00:00.000Z'

it('persists defaults atomically, rejects stale edits and round-trips backups', async () => {
  const first = await createIndexedDbStorage(scheduler, 'deck-default-races')
  const second = await createIndexedDbStorage(scheduler, 'deck-default-races')
  try {
    await first.appendEvents([makeDeckEvent(), ...makeNoteEvents()])
    const before = await first.readLibrary()
    const expected = before.decks[0]!
    await first.appendDeckChange({ kind: 'defaults', expected, cardTypes: ['production'] }, 'defaults', now)
    await expect(second.appendDeckChange({ kind: 'defaults', expected, cardTypes: ['recognition'] }, 'stale', now)).rejects.toBeInstanceOf(StaleDeckError)
    const after = await second.readLibrary()
    expect(after).toEqual({ ...before, decks: [{ ...expected, cardTypes: ['production'] }] })
    const events = await first.readEvents()
    const backup = readJsonBackup(writeJsonBackup(events, {}))
    expect(reduceEvents(backup.events, scheduler).decks).toEqual(after.decks)
    await expect(first.appendDeckChange({ kind: 'defaults', expected: after.decks[0]!, cardTypes: [] }, 'invalid', now)).rejects.toThrow()
    expect(await first.readEvents()).toEqual(events)
  } finally { first.close(); second.close() }
})

it.each([[], ['recognition', 'recognition'], ['cloze'], 'production'])('rejects invalid serialized defaults %j', cardTypes => {
  const event = makeDeckEvent({ cardTypes: cardTypes as never })
  expect(() => reduceEvents([event], scheduler)).toThrow()
  expect(() => readJsonBackup(JSON.stringify({ version: 1, events: [event], settings: {} }))).toThrow()
})

it('serializes competing names, renames and stale deletes between windows', async () => {
  const first = await createIndexedDbStorage(scheduler, 'deck-races')
  const second = await createIndexedDbStorage(scheduler, 'deck-races')
  try {
    await Promise.all([
      first.appendDeckChange({ kind: 'create', deck: travel }, 'a', now),
      expect(second.appendDeckChange({ kind: 'create', deck: { ...travel, id: 'b', name: ' TRAVEL ' } }, 'b', now)).rejects.toBeInstanceOf(StaleDeckError),
    ])
    await second.appendDeckChange({ kind: 'rename', expected: travel, name: ' Berlin ' }, 'c', now)
    await expect(first.appendDeckChange({ kind: 'delete', expected: travel }, 'd', now)).rejects.toBeInstanceOf(StaleDeckError)
    expect((await first.readLibrary()).decks).toEqual([{ ...travel, name: 'Berlin' }])
    expect(await first.readEvents()).toHaveLength(2)
  } finally { first.close(); second.close() }
})

it('preserves cards on rename and refuses to delete a deck after a note arrives', async () => {
  const storage = createMemoryStorage(scheduler)
  await storage.appendEvents([makeDeckEvent(travel), ...makeNoteEvents({ note: { deckId: travel.id } })])
  const before = await storage.readLibrary()
  await expect(storage.appendDeckChange({ kind: 'delete', expected: travel }, 'a', now)).rejects.toBeInstanceOf(StaleDeckError)
  await storage.appendDeckChange({ kind: 'rename', expected: travel, name: 'TRAVEL' }, 'b', now)
  expect(await storage.readLibrary()).toEqual({ ...before, decks: [{ ...travel, name: 'TRAVEL' }] })
})

it('keeps retired identities separate across replay and name reuse', async () => {
  const storage = createMemoryStorage(scheduler)
  await storage.appendEvents([makeDeckEvent(travel), ...makeNoteEvents({ note: { deckId: travel.id } })])
  await storage.appendNoteDeletion((await storage.readNotes())[0]!, 'remove', now)
  await storage.appendDeckChange({ kind: 'delete', expected: travel }, 'delete', now)
  await expect(storage.appendDeckChange({ kind: 'create', deck: travel }, 'again', now)).rejects.toBeInstanceOf(StaleDeckError)
  const replacement = { ...travel, id: 'replacement' }
  await storage.appendDeckChange({ kind: 'create', deck: replacement }, 'new', now)
  const { events } = readJsonBackup(writeJsonBackup(await storage.readEvents(), {}))
  expect(reduceEvents(events, scheduler).decks).toEqual([replacement])
  expect(reduceEvents([...events, makeDeckEvent(travel, 'later', '2027-01-01T00:00:00.000Z')], scheduler).decks).toEqual([replacement])
})

it.each(['capture', 'import'])('gives a deck created by %s its own ID on every device', async method => {
  const ids: string[] = []
  for (const device of ['phone', 'laptop']) {
    const storage = createMemoryStorage(scheduler)
    let id = 0
    const services = { storage, scheduler, ids: { generate: () => `${device}-${String(++id).padStart(2, '0')}` }, clock: { now: () => now } }
    const destination = { kind: 'new', name: 'Default' } as const
    if (method === 'capture') await addNote(makeCaptureInput(), services, destination)
    else await addNotes([makeCaptureInput()], services, destination)
    const { decks, notes } = await storage.readLibrary()
    expect(decks).toMatchObject([{ name: 'Default', cardTypes: ['recognition', 'production'] }])
    expect(notes[0]?.deckId).toBe(decks[0]!.id)
    ids.push(decks[0]!.id)
  }
  expect(ids.map(id => id.split('-')[0])).toEqual(['phone', 'laptop'])
})

it('accepts the name Default once', async () => {
  const storage = createMemoryStorage(scheduler)
  await storage.appendDeckChange({ kind: 'create', deck: { ...travel, name: 'Default' } }, 'a', now)
  await expect(storage.appendDeckChange({ kind: 'create', deck: { ...travel, id: 'b', name: ' default ' } }, 'b', now)).rejects.toBeInstanceOf(StaleDeckError)
  expect((await storage.readLibrary()).decks).toEqual([{ ...travel, name: 'Default' }])
})

it('deletes a legacy Default deck only when empty and keeps it deleted after reopening', async () => {
  const name = 'legacy-default-delete'
  const storage = await createIndexedDbStorage(scheduler, name)
  await storage.appendEvents([makeDeckEvent(), ...makeNoteEvents()])
  const expected = makeDeck()
  await expect(storage.appendDeckChange({ kind: 'delete', expected }, 'x', now)).rejects.toBeInstanceOf(StaleDeckError)
  await storage.appendNoteDeletion((await storage.readNotes())[0]!, 'remove', now)
  await storage.appendDeckChange({ kind: 'delete', expected }, 'y', now)
  storage.close()
  const reopened = await createIndexedDbStorage(scheduler, name)
  try {
    expect((await reopened.readLibrary()).decks).toEqual([])
    expect(await reopened.readEvents()).toHaveLength(5)
  } finally { reopened.close() }
})

it('commits only the winning named import across two IndexedDB connections', async () => {
  const first = await createIndexedDbStorage(scheduler, 'named-import-race')
  const second = await createIndexedDbStorage(scheduler, 'named-import-race')
  try {
    let id = 0
    const services = { scheduler, ids: { generate: () => String(++id) }, clock: { now: () => now } }
    const batches = [['bonjour', 'salut'], ['merci', 'au revoir']]
    const results = await Promise.allSettled([first, second].map((storage, index) =>
      addNotes(batches[index]!.map(targetText => makeCaptureInput({ targetText })),
        { ...services, storage }, { kind: 'new', name: 'Travel' }),
    ))

    expect(results.filter(result => result.status === 'rejected')).toEqual([
      { status: 'rejected', reason: expect.any(StaleDeckError) },
    ])
    const winner = results.findIndex(result => result.status === 'fulfilled')
    const { decks, notes, cards } = await first.readLibrary()
    expect(decks).toMatchObject([{ name: 'Travel' }])
    expect(notes).toMatchObject(batches[winner]!.map(targetText => ({ targetText, deckId: decks[0]!.id })))
    expect(cards).toMatchObject(notes.map(note => ({ noteId: note.id })))
    expect(await second.readEvents()).toHaveLength(5)
  } finally { first.close(); second.close() }
})

it('changes only the description, preserves sources and schedules and clears it in backups', async () => {
  const deck = makeDeck({ ...travel, cardTypes: ['recognition', 'production'] })
  const storage = await createIndexedDbStorage(scheduler, 'deck-description')
  try {
    await storage.appendEvent(makeDeckEvent(deck))
    let id = 0
    const services = { storage, scheduler, ids: { generate: () => 'desc-' + ++id }, clock: { now: () => now } }
    for (let i = 0; i < 8; i++) {
      await addNote(makeCaptureInput({ cardTypes: ['recognition', 'production'], targetText: 'word ' + i, source: 'page ' + i, targetLanguageCode: deck.targetLanguageCode, baseLanguageCode: deck.baseLanguageCode }), services, { kind: 'existing', deck })
    }
    const before = await storage.readLibrary()
    expect(before.cards).toHaveLength(16)
    const described = { ...deck, description: 'Guide' }
    await storage.appendDeckChange({ kind: 'rename', expected: deck, name: deck.name, description: ' Guide ' }, 'describe', now)
    expect(await storage.readLibrary()).toEqual({ ...before, decks: [described] })
    await expect(storage.appendDeckChange({ kind: 'rename', expected: deck, name: 'Paris' }, 'stale', now)).rejects.toBeInstanceOf(StaleDeckError)
    await storage.appendDeckChange({ kind: 'rename', expected: described, name: deck.name, description: ' ' }, 'clear', now)
    const backup = readJsonBackup(writeJsonBackup(await storage.readEvents(), {}))
    expect(reduceEvents(backup.events, scheduler).decks).toEqual([deck])
  } finally { storage.close() }
})

it.each([null, 1, '', ' padded '])('rejects invalid serialized description %j', description => {
  const event = makeDeckEvent({ description: description as never })
  expect(() => reduceEvents([event], scheduler)).toThrow()
  expect(() => readJsonBackup(JSON.stringify({ version: 1, events: [event], settings: {} }))).toThrow()
})
