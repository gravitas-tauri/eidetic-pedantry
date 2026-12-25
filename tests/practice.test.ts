import { expect, it } from 'vitest'
import { languagePack } from '../src/core/grammar'
import type { Lexeme } from '../src/core/lexicon'
import type { Card } from '../src/core/model'
import { same } from '../src/core/selection/saved'
import { deckReview, defaultPractice, selectPractice } from '../src/core/selection/practice'
import { presentQuestion } from '../src/core/selection/presentation'
import { createFsrsScheduler } from '../src/infra/scheduler/fsrs'
import { makeCard, makeDeck, makeLexeme, makeNote } from './fixtures'

const timestamp = '2026-01-01T00:00:00.000Z'
const schedulingState = createFsrsScheduler().initialState(timestamp)
const german = makeDeck({ targetLanguageCode: 'de' })
const zug = makeLexeme({ id: 'de:Zug:noun:m', lemma: 'Zug', gender: 'm', forms: { pl: ['Züge'], 'dat.pl': ['Zügen'] } })
const verb = makeLexeme({ id: 'de:machen:verb', lemma: 'machen', pos: 'verb' })
const note = makeNote({ targetText: 'Zug', meaning: 'train' })
const recognition = { ...makeCard(), schedulingState }
const production = { ...recognition, type: 'production' as const, id: 'p' }

function generated(word: Lexeme, features: string): Card {
  const form = languagePack(word.id.split(':')[0]!)!.inflectedForms(word).find(item => item.features === features)
  if (form?.status !== 'available') throw new Error(features)
  return { ...recognition, id: features, type: form.kind, requested: true,
    form: { lexemeId: word.id, features, prompt: form.prompt, answers: form.answers } }
}

it('presents German expressions without disclosing the article or altering the saved card', () => {
  const gender = generated(zug, 'def.nom.sg')
  const before = structuredClone(gender)
  expect(presentQuestion(gender, note, german, zug)).toMatchObject({
    prompt: { text: '___ Zug' }, answer: { text: 'der Zug' }, detail: 'masculine',
  })
  expect(gender).toEqual(before)
  expect(presentQuestion(generated(zug, 'pl'), note, german, zug)).toMatchObject({
    prompt: { text: 'der Zug' }, answer: { text: 'die Züge' },
  })
  expect(presentQuestion(generated(zug, 'dat.pl'), note, german, zug)?.answer.text).toBe('den Zügen')
  expect(presentQuestion(generated(zug, 'def.dat.pl'), note, german, zug)?.prompt.text).toContain('___ Zügen')
  expect(presentQuestion(recognition, note, german, zug)?.prompt.text).toBe('der Zug')
  expect(presentQuestion(production, note, german, zug)?.answer.text).toBe('der Zug')
  expect(presentQuestion(recognition, { ...note, targetText: 'der Zug' }, german, zug)?.prompt.text).toBe('der Zug')
  expect(presentQuestion(recognition, note, german)?.prompt.text).toBe('Zug')
})

it('elides a French article, preserves alternatives and leaves an uncertain initial sound alone', () => {
  const school = makeLexeme({ lemma: 'école', forms: { pl: ['écoles'] } })
  const french = makeDeck()
  const item = makeNote({ targetText: school.lemma })
  expect(presentQuestion(generated(school, 'def.sg'), item, french, school)).toMatchObject({
    prompt: { text: '___ école' }, answer: { text: 'l’école' }, detail: 'feminine',
  })
  expect(presentQuestion(generated(school, 'pl'), item, french, school)).toMatchObject({
    prompt: { text: 'l’école' }, answer: { text: 'les écoles' },
  })
  const work = makeLexeme({ lemma: 'travail', gender: 'm', forms: { pl: ['travaux', 'travails'] } })
  expect(presentQuestion(generated(work, 'pl'), item, french, work)?.answer.text).toBe('les travaux, les travails')
  const hero = makeLexeme({ lemma: 'héros', gender: 'm' })
  expect(presentQuestion(recognition, makeNote({ targetText: 'héros' }), french, hero)?.prompt.text).toBe('héros')
})

it('treats deck review as recognition and production even with existing grammar cards', () => {
  const notes = [note, makeNote({ id: 'other', deckId: 'other' })]
  const cards = [recognition, production, generated(zug, 'pl'), { ...recognition, id: 'other', noteId: 'other' }]
  const links = new Map([[note.id, { type: 'noteLinked', noteId: note.id, lexemeId: zug.id, id: 'link',
    via: 'import', side: 'target', timestamp, schemaVersion: 1 } as const]])
  const library = { notes, cards, links, decks: [german, makeDeck({ id: 'other' })] }
  const shortcut = deckReview([german.id])
  const explicit = { ...defaultPractice(), decks: [german.id] }
  expect(same(shortcut, explicit)).toBe(true)
  expect(same(shortcut, { ...explicit, objectives: ['recognition'] })).toBe(false)
  expect(selectPractice(library, shortcut, []).cards).toEqual([recognition, production])
  expect(selectPractice(library, explicit, []).cards).toEqual([recognition, production])
})

it('narrows translations to the union of linked classes, independently of missing grammar cards', () => {
  const notes = [note, makeNote({ id: 'v', targetText: 'machen' }),
    makeNote({ id: 'u', targetText: 'Bahnhof', grammar: { pos: 'noun' } }), makeNote({ id: 's', targetText: 'Vielen Dank!' })]
  const copies = [zug, verb].map(lexeme => ({ lexeme, version: '2026-01-01', inLexicon: false }))
  const links = new Map(copies.map(({ lexeme }, i) => {
    const noteId = notes[i]!.id
    return [noteId, { type: 'noteLinked', noteId, lexemeId: lexeme.id, id: 'link' + i,
      via: 'import', side: 'target', timestamp, schemaVersion: 1 } as const]
  }))
  const cards = [...notes.map(n => ({ ...production, id: n.id, noteId: n.id })), generated(zug, 'def.nom.sg'),
    generated(zug, 'def.dat.pl'), generated(zug, 'pl')]
  const library = { notes, cards, decks: [german], links }
  const practice = defaultPractice()
  expect(selectPractice(library, practice, copies).cards.map(c => c.id)).toEqual(['n', 'v', 'u', 's'])
  expect(selectPractice(library, { ...practice, review: true }, copies).cards).toEqual(cards.slice(0, 4))
  expect(selectPractice(library, { ...practice, review: true, decks: ['missing'] }, copies).cards).toEqual([])
  practice.objectives = ['production', 'gender', 'plural']
  expect(selectPractice(library, practice, copies).cards.map(c => c.id)).toEqual(['n', 'def.nom.sg', 'pl'])
  practice.objectives.push('conjugation')
  expect(selectPractice(library, practice, copies).cards.map(c => c.id)).toEqual(['n', 'v', 'def.nom.sg', 'pl'])
  practice.objectives = ['declension']
  practice.cases = ['dat']
  expect(selectPractice(library, practice, copies).cards.map(c => c.id)).toEqual(['def.dat.pl'])
  practice.objectives = []
  expect(selectPractice(library, practice, copies).cards).toEqual([])
})

it('selects whole tenses and adjective groups including deselected forms only in filtered practice', () => {
  const notes = [makeNote({ id: 'v', targetText: 'machen' }), makeNote({ id: 'a', targetText: 'gut' })]
  const adj = makeLexeme({ pos: 'adj', id: 'de:gut:adj', lemma: 'gut' })
  const copies = [verb, adj].map(lexeme => ({ lexeme, version: '2026-01-01', inLexicon: true }))
  const links = new Map(copies.map(({ lexeme }, i) => {
    const noteId = notes[i]!.id
    return [noteId, { type: 'noteLinked', noteId, lexemeId: lexeme.id, id: 'link' + i,
      via: 'import', side: 'target', timestamp, schemaVersion: 1 } as const]
  }))
  function form(features: string, word: Lexeme): Card {
    return { ...recognition, id: features, requested: true, type: word === verb ? 'conjugation' : 'agreement',
      noteId: word === verb ? 'v' : 'a', form: { features, lexemeId: word.id, prompt: 'cue', answers: ['answer'] } }
  }
  const cards = [...['ind.pres.1.sg', 'ind.pres.3.pl', 'ind.pret.2.sg'].map(key => form(key, verb)),
    ...['weak.dat.m.sg', 'weak.dat.pl', 'strong.dat.m.sg', 'weak.acc.pl'].map(key => form(key, adj)),
    { ...form('ind.pres.2.pl', verb), requested: false },
    form('weak.dat.f.sg', { ...adj, id: 'de:alt:adj' })]
  const result = selectPractice({ notes, cards, links, decks: [german] }, {
    ...defaultPractice(), objectives: ['conjugation', 'agreement'], tenses: ['pres'], strengths: ['weak'], adjectiveCases: ['dat'],
  }, copies)
  expect(result.cards.map(c => c.id)).toEqual(['ind.pres.1.sg', 'ind.pres.3.pl', 'weak.dat.m.sg', 'weak.dat.pl', 'ind.pres.2.pl'])
  const review = selectPractice({ notes, cards, links, decks: [german] }, { ...defaultPractice(), review: true }, copies)
  expect(review.cards).toEqual([])
})

it('defaults identical noun forms to singular and avoids contradictory articles on either side', () => {
  const teacher = makeLexeme({ lemma: 'Lehrer', gender: 'm', forms: { pl: ['Lehrer'] } })
  for (const card of [recognition, production]) {
    const expression = (word: Lexeme, targetText: string, number?: 'sg' | 'pl') => {
      const item = makeNote({ targetText, grammar: number ? { number } : {} })
      const sides = presentQuestion(card, item, german, word)!
      return card === recognition ? sides.prompt.text : sides.answer.text
    }
    expect(expression(teacher, 'Lehrer')).toBe('der Lehrer')
    expect(expression(teacher, 'Lehrer', 'pl')).toBe('die Lehrer')
    expect(expression(zug, 'Zug', 'pl')).toBe('Zug')
    expect(expression(zug, 'Züge', 'sg')).toBe('Züge')
    expect(expression(zug, 'Züge')).toBe('die Züge')
  }
})
