import { expect, it } from 'vitest'
import { defaultPractice, selectPractice } from '../src/core/selection/practice'
import { createFsrsScheduler } from '../src/infra/scheduler/fsrs'
import { createMemoryStorage } from '../src/infra/storage/memory'
import { loadStudySnapshot } from '../src/modules/study'
import { makeDeck, makeDeckEvent, makeNote, makeNoteEvents } from './fixtures'

const scheduler = createFsrsScheduler()
const now = '2026-01-01T12:00:00.000Z'
const decks = [makeDeck(), makeDeck({ id: 'other', baseLanguageCode: 'de' }),
  makeDeck({ id: 'third' }), makeDeck({ id: 'german', targetLanguageCode: 'de' })]
const tags = ['travel', 'work']

it('matches any selected deck and every tag, keeping notes without cards', () => {
  const notes = decks.map(deck => makeNote({ id: deck.id, deckId: deck.id, tags }))
  notes.push(makeNote({ id: 'partial', tags: ['work'] }))
  const criteria = { ...defaultPractice(), decks: ['default', 'other', 'german'], tags }
  const result = selectPractice({ decks, notes, links: new Map(), cards: [] }, criteria, [])
  expect(result.notes.map(note => note.id)).toEqual(['default', 'other', 'german'])
  expect(result.cards).toEqual([])
})

it('applies visibility and Settings without changing stored data or an earlier snapshot', async () => {
  const storage = createMemoryStorage(scheduler)
  const services = { storage, scheduler, clock: { now: () => now }, ids: { generate: () => 'new' } }
  await storage.appendEvents([makeDeckEvent(), ...['a', 'b', 'c', 'd'].flatMap(id =>
    makeNoteEvents({ note: { id, tags }, card: { id, type: id === 'd' ? 'production' : 'recognition' },
      noteEventId: id + '1', cardEventId: id + '2' }))])
  await storage.writeSettings({ 'cardVisibility:b': 'suspended', 'cardVisibility:c': '2026-01-02T00:00:00.000Z',
    preferences: { activeLanguages: ['fr'], enabledCardTypes: ['recognition'], theme: 'light', strictness: 'strict' } })
  const before = await storage.readEvents()
  const criteria = { ...defaultPractice(), tags, decks: ['default'] }
  const snapshot = await loadStudySnapshot(services, criteria)
  expect(await storage.readEvents()).toEqual(before)
  const note = snapshot.notes.find(item => item.id === 'a')!
  await storage.appendNoteEdit(note, { ...note, tags: [] }, 'edit', '2026-01-02T00:00:00.000Z')
  expect((await loadStudySnapshot(services, criteria)).cards).toEqual([])
  expect(snapshot.cards.map(item => item.card.id)).toEqual(['a'])
})
