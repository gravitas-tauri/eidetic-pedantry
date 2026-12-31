import { expect, it } from 'vitest'
import { defaultPractice, selectPractice } from '../src/core/selection/practice'
import { createFsrsScheduler } from '../src/infra/scheduler/fsrs'
import { createMemoryStorage } from '../src/infra/storage/memory'
import { loadPractice, loadStudySnapshot, previewPractice } from '../src/modules/study'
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

it('applies visibility and ignores legacy settings without changing stored data or an earlier snapshot', async () => {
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
  expect((await loadStudySnapshot(services, criteria)).cards.map(item => item.card.id)).toEqual(['d'])
  expect(snapshot.cards.map(item => item.card.id)).toEqual(['a', 'd'])
})

async function mixedPractice(type: 'agreement' | 'conjugation', entries: [string, string, string[]][]) {
  const storage = createMemoryStorage(scheduler)
  const services = { storage, scheduler, clock: { now: () => now }, ids: { generate: () => 'unused' } }
  for (const [language, lemma, forms] of entries) {
    const lexemeId = language + ':' + lemma + (type === 'agreement' ? ':adj' : ':verb')
    const [note] = makeNoteEvents({ note: { id: lemma, deckId: language, targetText: lemma }, noteEventId: '1' + language })
    await storage.appendEvents([
      makeDeckEvent({ id: language, targetLanguageCode: language }, '0' + language), note,
      { type: 'noteLinked', id: '2' + language, noteId: lemma, timestamp: now, schemaVersion: 1, lexemeId, side: 'target', via: 'import' },
      ...forms.map(features => ({
        type: 'cardAdded' as const, id: '3' + language + features, schemaVersion: 2 as const, timestamp: now, reportedAt: now, parentIds: [],
        card: { id: language + ':' + features, schemaVersion: 2 as const, noteId: lemma, type,
          form: { lexemeId, features, prompt: lemma, answers: ['answer'] } },
      })),
    ])
  }
  return services
}

it('keeps French agreement in preview and Study when refining German case or strength', async () => {
  const french = ['f.sg', 'm.pl', 'f.pl']
  const german = ['weak.dat.pl', 'weak.acc.pl', 'strong.dat.pl']
  const services = await mixedPractice('agreement', [['fr', 'petit', french], ['de', 'gut', german]])
  const data = await loadPractice(services)
  for (const [adjectiveCases, strengths, expected] of [
    [['dat'], [], ['weak.dat.pl', 'strong.dat.pl']],
    [[], ['weak'], ['weak.dat.pl', 'weak.acc.pl']],
    [['dat'], ['weak'], ['weak.dat.pl']],
  ] as const) {
    const criteria = defaultPractice()
    criteria.objectives = ['agreement']
    criteria.adjectiveCases = [...adjectiveCases]
    criteria.strengths = [...strengths]
    const ids = [...french.map(key => 'fr:' + key), ...expected.map(key => 'de:' + key)].sort()
    expect(previewPractice(data, criteria, now).cards.map(card => card.id).sort()).toEqual(ids)
    expect((await loadStudySnapshot(services, criteria)).cards.map(item => item.card.id).sort()).toEqual(ids)
  }
})

it('filters both languages by tense even when only one supports the selected value', async () => {
  const services = await mixedPractice('conjugation', [
    ['fr', 'parler', ['ind.pres.1.sg', 'ind.pc.1.sg']],
    ['de', 'machen', ['ind.pres.1.sg', 'ind.pret.1.sg']],
  ])
  const data = await loadPractice(services)
  for (const [tense, expected] of [
    ['pret', ['de:ind.pret.1.sg']],
    ['pc', ['fr:ind.pc.1.sg']],
    ['pres', ['de:ind.pres.1.sg', 'fr:ind.pres.1.sg']],
  ] as const) {
    const criteria = defaultPractice()
    criteria.objectives = ['conjugation']
    criteria.tenses = [tense]
    expect(previewPractice(data, criteria, now).cards.map(card => card.id).sort()).toEqual(expected)
    expect((await loadStudySnapshot(services, criteria)).cards.map(item => item.card.id).sort()).toEqual(expected)
  }
})
