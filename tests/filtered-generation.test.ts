import 'fake-indexeddb/auto'
import { expect, it } from 'vitest'
import { defaultPractice } from '../src/core/selection/practice'
import { createIndexedDbStorage } from '../src/infra/storage/indexeddb'
import { createFsrsScheduler } from '../src/infra/scheduler/fsrs'
import { changeCardVisibility, generateForStart, gradeCard, loadPractice, loadStudySnapshot, previewPractice } from '../src/modules/study'
import { makeDeckEvent, makeLexeme, makeNoteEvents } from './fixtures'

it('plans available forms offline, rolls back a failed batch and reuses each note’s cards across concurrent starts', async () => {
  const scheduler = createFsrsScheduler()
  const storage = await createIndexedDbStorage(scheduler, 'filtered-generation')
  const timestamp = '2026-02-02T00:00:00.000Z'
  let counter = 0
  const services = { storage, scheduler, clock: { now: () => timestamp }, ids: { generate: () => 'study' + ++counter } }
  const practice = defaultPractice()
  practice.tags = ['travel']
  practice.decks = ['default', 'other']
  practice.objectives = ['conjugation']
  practice.tenses = ['pres']
  const word = makeLexeme({ lemma: 'aller', pos: 'verb', forms: { 'ind.pres.1.sg': ['vais'] } })
  try {
    await storage.appendEvents([makeDeckEvent(), makeDeckEvent({ id: 'other', name: 'Other' }, 'other')])
    for (const id of ['default', 'other', 'unlinked']) {
      const [note] = makeNoteEvents({ note: { id, targetText: 'aller', tags: ['travel'], deckId: id === 'other' ? id : 'default' }, noteEventId: id + 'note' })
      await storage.appendEvent(note)
      if (id !== 'unlinked') await storage.appendEvent({ type: 'noteLinked', id: id + 'link', noteId: id,
        lexemeId: word.id, timestamp, schemaVersion: 1, via: 'import', side: 'target' })
    }
    await storage.lexiconStore.saveLexeme({ lexeme: word, version: '2026-01-01', inLexicon: true })
    const before = await storage.readEvents()
    const preview = previewPractice(await loadPractice(services), practice, timestamp)
    expect(preview.missing.map(item => item.form?.answers)).toEqual([['vais'], ['vais']])
    expect(preview.cards).toEqual([])
    expect(await storage.readEvents()).toEqual(before)
    await expect(generateForStart({ ...services, ids: { generate: () => 'duplicate' } }, practice)).rejects.toThrow()
    expect(await storage.readEvents()).toEqual(before)
    await Promise.all([generateForStart(services, practice), generateForStart(services, practice)])
    const generated = await storage.readEvents()
    const cards = (await loadStudySnapshot(services, practice)).cards
    expect(cards.map(item => item.card.noteId).sort()).toEqual(['default', 'other'])
    expect((await loadStudySnapshot(services, { ...defaultPractice(), review: true })).cards).toEqual([])
    expect(generated.slice(before.length).map(event => event.type)).toEqual(['cardAdded', 'cardAdded'])
    const first = cards[0]!.card.id
    await changeCardVisibility(first, 'suspend', services)
    await generateForStart(services, practice)
    expect(await storage.readEvents()).toEqual(generated)
    expect((await loadStudySnapshot(services, practice)).cards).toEqual(cards.slice(1))
    await changeCardVisibility(first, 'resume', services)
    expect((await loadStudySnapshot(services, practice)).cards).toEqual(cards)
    await gradeCard(first, 'good', services)
    const history = await storage.readEvents()
    const original = (await loadStudySnapshot(services, practice)).cards
    const refresh = (answers: string[]) => storage.lexiconStore.saveLexeme({
      lexeme: { ...word, forms: { 'ind.pres.1.sg': answers } }, version: '2026-02-02', inLexicon: true,
    })
    await refresh(['vais', 'vas'])
    const updated = original.map(item => ({ ...item, card: { ...item.card,
      form: { ...item.card.form, answers: ['vais', 'vas'] } } }))
    expect(previewPractice(await loadPractice(services), practice, timestamp).cards).toEqual(updated.map(item => item.card))
    expect(await generateForStart(services, practice)).toBe(false)
    expect((await loadStudySnapshot(services, practice)).cards).toEqual(updated)
    expect(original[0]!.card.form?.answers).toEqual(['vais'])
    await refresh([])
    expect((await loadStudySnapshot(services, practice)).cards).toEqual(original)
    expect(await storage.readEvents()).toEqual(history)
  } finally {
    storage.close()
  }
})

it.each([false, true])('counts German noun questions and creates missing directions once, plural-only %s', async pluralOnly => {
  const scheduler = createFsrsScheduler()
  const storage = await createIndexedDbStorage(scheduler, 'noun-questions-' + pluralOnly)
  const timestamp = '2026-02-02T00:00:00.000Z'
  let counter = 0
  const services = { storage, scheduler, clock: { now: () => timestamp }, ids: { generate: () => 'noun' + ++counter } }
  const lemma = pluralOnly ? 'Eltern' : 'Haus'
  const plural = pluralOnly ? lemma : 'Häuser'
  const lexeme = makeLexeme({ id: 'de:' + lemma + ':noun:n', lemma, gender: 'n', tags: pluralOnly ? ['plural-only'] : [],
    forms: { pl: [plural], 'acc.sg': [lemma], 'dat.sg': [lemma], 'gen.sg': ['Hauses'],
      'acc.pl': [plural], 'dat.pl': [pluralOnly ? lemma : 'Häusern'], 'gen.pl': [plural] } })
  try {
    await storage.appendEvents([makeDeckEvent({ targetLanguageCode: 'de' }),
      ...makeNoteEvents({ note: { targetText: lemma } }),
      { type: 'noteLinked', id: 'link', noteId: 'n', lexemeId: lexeme.id, timestamp, schemaVersion: 1, via: 'import', side: 'target' }])
    await storage.lexiconStore.saveLexeme({ lexeme, version: '2026-01-01', inLexicon: true })
    await changeCardVisibility('c', 'suspend', services)
    const practice = defaultPractice()
    practice.wordTypes = ['noun']
    practice.objectives.push('gender', 'plural', 'declension')
    const preview = previewPractice(await loadPractice(services), practice, timestamp)
    const n = pluralOnly ? 1 : 2
    expect(preview.counts).toEqual({ recognition: 0, production: 1, gender: n - 1, plural: n - 1,
      declension: 3 * n, agreement: 0, conjugation: 0 })
    expect(preview.refinements.cases).toEqual({ acc: n, dat: n, gen: n })
    expect(preview.refinements.adjectiveCases.nom).toBe(0)
    expect(preview.missing).toHaveLength(pluralOnly ? 4 : 9)
    await Promise.all([generateForStart(services, practice), generateForStart(services, practice)])
    const snapshot = await loadStudySnapshot(services, practice)
    expect(snapshot.cards).toHaveLength(preview.missing.length)
    expect(snapshot.suspended.map(card => card.id)).toEqual(['c'])
    expect(await storage.readCards()).toHaveLength(preview.missing.length + 1)
  } finally {
    storage.close()
  }
})
