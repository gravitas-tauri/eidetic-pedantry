import { expect, it } from 'vitest'
import { languagePack, matchesWord, validGrammar, validLexemeId } from '../src/core/lexicon'
import { german } from '../src/core/grammar/de'
import { readJsonBackup, writeJsonBackup } from '../src/infra/importExport/json'
import { reduceEvents } from '../src/core/events'
import { createFsrsScheduler } from '../src/infra/scheduler/fsrs'
import { makeDeckEvent, makeNoteEvents } from './fixtures'

it('keeps German annotations separate from French and leaves phrases intact', () => {
  expect(languagePack('de')).toBe(german)
  const grammar = { pos: 'noun', gender: 'n' }
  expect(german.extract('Haus (n.)')).toEqual({ targetText: 'Haus', grammar })
  expect(validGrammar(grammar, 'de')).toBe(true)
  expect(validGrammar(grammar, 'fr')).toBe(false)
  expect(german.clean('das Haus')).toMatchObject({ lemma: 'Haus', hints: grammar })
  expect(german.clean('der See', { gender: 'f' })).toMatchObject({ hints: { gender: 'f' } })
  expect(german.clean('sich freuen')).toMatchObject({ lemma: 'freuen', hints: { pos: 'verb', reflexive: true } })
  const phrase = 'Abschied nehmen (von jdm.)'
  expect(german.extract(phrase)).toEqual({ targetText: phrase })
  expect(german.clean(phrase)).toEqual({ kind: 'not-a-word' })
})

it('indexes nominative plural separately from dative plural and matches die without assuming gender', () => {
  const result = german.fromWiktextract({
    lang_code: 'de', word: 'Haus', pos: 'noun', senses: [{ tags: ['neuter', 'strong'] }],
    forms: [
      { form: 'Häuser', tags: ['plural'] },
      { form: 'Häusern', tags: ['dative', 'plural', 'definite'] },
      { form: 'Hauser', tags: ['plural', 'nonstandard'] },
    ],
  })
  expect(result).toMatchObject({ kind: 'kept', lexeme: { id: 'de:Haus:noun:n', forms: { pl: ['Häuser'], 'dat.pl': ['Häusern'] } } })
  const query = german.clean('die Häuser')
  expect(query).toEqual({ kind: 'word', lemma: 'Häuser', hints: { pos: 'noun', plural: true } })
  if (result.kind === 'kept' && query.kind === 'word') expect(matchesWord(result.lexeme, german, query)).toBe(true)
  expect(german.fromWiktextract({ lang_code: 'de', word: 'Häuser', pos: 'noun', senses: [{ form_of: [{ word: 'Haus' }] }] }))
    .toEqual({ kind: 'skipped', reason: 'inflected-form' })
})

it('keeps German verb and adjective forms under distinct feature keys', () => {
  expect(german.fromWiktextract({ lang_code: 'de', word: 'aufstehen', pos: 'verb', forms: [
    { form: 'steht auf', tags: ['present', 'singular', 'third-person'] },
    { form: 'aufgestanden', tags: ['participle', 'past'] },
    { form: 'sein', tags: ['auxiliary'] },
  ] })).toMatchObject({ lexeme: { forms: { 'ind.pres.3.sg': ['steht auf'], 'ptcp.past': ['aufgestanden'] }, tags: ['aux:sein'] } })
  expect(german.fromWiktextract({ lang_code: 'de', word: 'schön', pos: 'adj', forms: [
    { form: 'schöner', tags: ['comparative'] },
    { form: 'schönes', tags: ['neuter', 'strong', 'singular', 'nominative'] },
  ] })).toMatchObject({ lexeme: { forms: { comp: ['schöner'], 'strong.nom.n.sg': ['schönes'] } } })
})

it('replays German neuter links from backup while requiring noun genders', () => {
  expect(validLexemeId('de:Haus:noun')).toBe(false)
  const backup = writeJsonBackup([
    makeDeckEvent({ targetLanguageCode: 'de' }),
    ...makeNoteEvents({ note: { targetText: 'Haus', meaning: 'house' } }),
    { type: 'noteLinked', id: 'link', timestamp: '2027-01-01T00:00:00.000Z', schemaVersion: 1,
      noteId: 'n', side: 'target', via: 'person', lexemeId: 'de:Haus:noun:n' },
  ], {})
  expect(reduceEvents(readJsonBackup(backup).events, createFsrsScheduler()).links.get('n')).toMatchObject({ lexemeId: 'de:Haus:noun:n' })
})
