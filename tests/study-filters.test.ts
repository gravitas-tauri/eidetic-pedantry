import { expect, it } from 'vitest'
import { emptyFilter, matchStudy } from '../src/core/selection/filters'
import { createFsrsScheduler } from '../src/infra/scheduler/fsrs'
import { createMemoryStorage } from '../src/infra/storage/memory'
import { loadStudySnapshot } from '../src/modules/study'
import { makeCard, makeDeck, makeDeckEvent, makeLexeme, makeNote, makeNoteEvents } from './fixtures'

const scheduler = createFsrsScheduler()
const now = '2026-01-01T12:00:00.000Z'
const decks = [makeDeck(), makeDeck({ id: 'other', baseLanguageCode: 'de' }),
  makeDeck({ id: 'third' }), makeDeck({ id: 'german', targetLanguageCode: 'de' })]
const tags = ['travel', 'work']
const saved = { lexeme: makeLexeme(), version: '2026-01-01', inLexicon: false }
const link = { type: 'noteLinked', id: 'link', schemaVersion: 1, noteId: 'n', lexemeId: saved.lexeme.id,
  via: 'import', side: 'target', timestamp: now } as const
const library = { decks, links: new Map([['n', link]]), notes: [makeNote({ targetText: 'oasis' })], cards: [] }
const filter = { ...emptyFilter(), targets: ['fr'] }

it('requires every tag and combines deck, language, grammar and type without dropping missing questions', () => {
  const verb = makeNote({ tags, grammar: { pos: 'verb' } })
  const notes = [verb, { ...verb, id: 'b', deckId: 'other' }, { ...verb, id: 'c', deckId: 'third' },
    { ...verb, id: 'd', tags: ['work'] }, makeNote({ id: 'e', tags, grammar: { pos: 'noun' } })]
  const criteria = { ...filter, decks: ['default', 'other'], tags, grammar: { pos: 'verb' } }
  const result = matchStudy({ ...library, notes }, { ...criteria, types: ['production'] }, [])
  expect(result.notes.map(note => note.id)).toEqual(['n', 'b'])
  expect(result.missing).toEqual([{ noteId: 'n', key: 'production' }, { noteId: 'b', key: 'production' }])
  expect(matchStudy({ ...library, notes }, { ...criteria, bases: ['de'] }, []).notes).toEqual([notes[1]])
})

it('inherits matching saved grammar per field without inferring singular or using dictionary tags', () => {
  const feminine = { ...filter, grammar: { pos: 'noun', gender: 'f' } }
  expect(matchStudy(library, feminine, [saved]).notes).toEqual(library.notes)
  const explicit = { ...library, notes: [makeNote({ targetText: 'oasis', grammar: { gender: 'm' } })] }
  expect(matchStudy(explicit, feminine, [saved]).notes).toEqual([])
  expect(matchStudy(explicit, { ...filter, grammar: { gender: 'm' } }, [saved]).notes).toEqual(explicit.notes)
  expect(matchStudy(library, { ...filter, grammar: { number: 'sg' } }, [saved]).notes).toEqual([])
  expect(matchStudy(library, { ...filter, tags: ['travel'] }, [{ ...saved, lexeme: { ...saved.lexeme, tags } }]).notes).toEqual([])
  expect(matchStudy(library, feminine, [{ ...saved, lexeme: { ...saved.lexeme, lemma: 'livre' } }]).notes).toEqual([])
})

it('allows recognition across pairs but requires one target for grammar', () => {
  const notes = [makeNote(), makeNote({ id: 'g', deckId: 'german' })]
  const cards = notes.map(note => ({ ...makeCard({ id: note.id, noteId: note.id }), schedulingState: scheduler.initialState(now) }))
  const mixed = { ...filter, targets: ['fr', 'de'] }
  expect(matchStudy({ ...library, notes, cards }, { ...mixed, types: ['recognition'] }, []).cards).toEqual(cards)
  expect(() => matchStudy(library, { ...mixed, types: ['plural'] }, [])).toThrow('one target')
  expect(() => matchStudy(library, { ...mixed, grammar: { pos: 'noun' } }, [])).toThrow('one target')
})

it('matches a singular note independently of its plural and distinguishes equal answers by subject', () => {
  const notes = [makeNote({ targetText: 'oasis', grammar: { number: 'sg' } })]
  function question(type: 'conjugation' | 'article' | 'plural', features: string) {
    return { ...makeCard({ type, id: features }), requested: true, schedulingState: scheduler.initialState(now),
      form: { lexemeId: link.lexemeId, features, answers: ['same'], prompt: features } }
  }
  const cards = [question('plural', 'pl'), question('article', 'def.sg'),
    question('conjugation', 'ind.pres.1.sg'), question('conjugation', 'ind.pres.3.sg')]
  const recognition = { ...makeCard(), schedulingState: scheduler.initialState(now) }
  const data = { ...library, notes, cards: [...cards, recognition] }
  const combined = matchStudy(data, {
    ...filter, grammar: { gender: 'f', number: 'sg' }, types: ['recognition', 'conjugation', 'plural'],
    forms: [{ kind: 'conjugation', features: 'ind.pres.3.sg' }],
  }, [saved])
  expect(combined.cards).toEqual([cards[0], cards[3], recognition])
  expect(combined.missing).toEqual([])
  expect(matchStudy(data, { ...filter, grammar: { number: 'sg' }, types: ['plural'] }, [saved]).cards).toEqual([cards[0]])
  const result = matchStudy(data, { ...filter, types: ['conjugation'], forms: [
    { kind: 'conjugation', features: 'ind.pres.3.sg' }, { kind: 'conjugation', features: 'ind.pres.2.sg' },
  ] }, [saved])
  expect(result.cards).toEqual([cards[3]])
  expect(result.missing).toEqual([{ noteId: 'n', key: 'conjugation:ind.pres.2.sg' }])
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
  const criteria = { ...filter, tags, decks: ['default'] }
  const snapshot = await loadStudySnapshot(services, criteria)
  expect(await storage.readEvents()).toEqual(before)
  const note = snapshot.notes.find(item => item.id === 'a')!
  await storage.appendNoteEdit(note, { ...note, tags: [] }, 'edit', '2026-01-02T00:00:00.000Z')
  expect((await loadStudySnapshot(services, criteria)).cards).toEqual([])
  expect(snapshot.cards.map(item => item.card.id)).toEqual(['a'])
})

it('reports missing questions for a tag filter without a card type restriction', () => {
  const notes = [makeNote({ id: 'empty', tags }), makeNote({ id: 'other', tags: [] })]
  const result = matchStudy({ ...library, notes }, { ...emptyFilter(), tags: ['travel'] }, [])
  expect(result.cards).toEqual([])
  expect(result.missing).toEqual([{ noteId: 'empty', key: 'recognition' }, { noteId: 'empty', key: 'production' }])
})

it('checks available forms in the source language and excludes existing cards from missing questions', () => {
  const notes = [makeNote({ targetText: 'oasis', tags })]
  const cards = [{ ...makeCard(), schedulingState: scheduler.initialState(now) }]
  const result = matchStudy({ ...library, notes, cards }, { ...emptyFilter(), tags, targets: ['de', 'fr'] }, [saved])
  expect(result.cards).toEqual(cards)
  expect(result.missing.map(item => item.key).sort()).toEqual(['article:def.sg', 'plural:pl', 'production'])
})
