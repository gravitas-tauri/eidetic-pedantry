import { expect, it } from 'vitest'
import { grammarWarnings, languagePack, resolveGrammar } from '../src/core/grammar'
import { makeLexeme } from './fixtures'

const french = languagePack('fr')!.fields

it('keeps explicit grammar separate from defaults and leaves unknown number empty', () => {
  const word = makeLexeme({ lemma: 'maison', forms: { pl: ['maisons'] } })
  const explicit = Object.freeze({ number: 'pl' as const })
  const result = resolveGrammar(french, explicit, word)
  expect(result.defaults).toEqual({ pos: 'noun', gender: 'f' })
  expect(result.effective).toEqual({ pos: 'noun', gender: 'f', number: 'pl' })
  expect(resolveGrammar(french, explicit).effective).toEqual(explicit)
  expect(resolveGrammar(french).effective).toEqual({})
})

it('inherits plural only with evidence, respects pack compatibility and flags contradictions', () => {
  const word = makeLexeme({ gender: 'mf', tags: ['plural-only'] })
  const result = resolveGrammar(french, { gender: 'f' }, word)
  expect(result.effective).toEqual({ pos: 'noun', gender: 'f', number: 'pl' })
  expect(result.conflicts.size).toBe(0)
  expect(resolveGrammar(french, { number: 'sg' }, word).conflicts).toEqual(new Set(['number']))
  expect(resolveGrammar(french, { pos: 'verb' }, word)).toMatchObject({
    effective: { pos: 'verb' }, defaults: { pos: 'noun' }, conflicts: new Set(['pos']),
  })
  const german = languagePack('de')!.fields
  const noun = makeLexeme({ id: 'de:Haus:noun:n', lemma: 'Haus', gender: 'n' })
  expect(resolveGrammar(german, { gender: 'm' }, noun).conflicts).toEqual(new Set(['gender']))
  expect(resolveGrammar(german, {}, noun).effective.gender).toBe('n')
})

it('warns only when the linked forms contradict the number used in the note', () => {
  const pack = languagePack('de')!
  const word = makeLexeme({ lemma: 'Zug', gender: 'm', forms: { pl: ['Züge'] } })
  expect(grammarWarnings(pack, 'der Zug', { number: 'pl' }, word).get('number')).toContain('Züge')
  expect(grammarWarnings(pack, 'Züge', { number: 'sg' }, word).get('number')).toContain('Zug')
  expect(grammarWarnings(pack, 'Züge', { number: 'pl' }, word).size).toBe(0)
  expect(grammarWarnings(pack, 'Zug', { number: 'pl' }, { ...word, forms: {} }).size).toBe(0)
  expect(grammarWarnings(pack, 'der zug', { number: 'pl' }, word).get('number')).toContain('Züge')
  expect(grammarWarnings(pack, 'ZUGE', { number: 'sg' }, word).get('number')).toContain('Zug')
  const cafe = makeLexeme({ lemma: 'café', forms: { pl: ['cafés'] } })
  expect(grammarWarnings(languagePack('fr'), 'le CAFE', { number: 'pl' }, cafe).get('number')).toContain('cafés')
  const teacher = { ...word, lemma: 'Lehrer', forms: { pl: ['Lehrer'] } }
  for (const number of ['sg', 'pl'] as const) {
    expect(grammarWarnings(pack, 'Lehrer', { number }, teacher).size).toBe(0)
  }
})
