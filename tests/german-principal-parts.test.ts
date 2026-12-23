import { expect, it } from 'vitest'
import { german } from '../src/core/grammar/de'

it('fills singular principal parts despite different second-person and plural forms', () => {
  const result = german.fromWiktextract({
    lang_code: 'de', word: 'stolzieren', pos: 'verb', senses: [{}],
    head_templates: [{ expansion: 'past tense stolzierte, past participle stolziert' }],
    forms: [
      { form: 'stolziertest', tags: ['past', 'singular', 'second-person'] },
      { form: 'stolzierten', tags: ['past', 'plural', 'third-person'] },
    ],
  })
  expect(result).toMatchObject({ lexeme: { forms: {
    'ind.pret.1.sg': ['stolzierte'], 'ind.pret.3.sg': ['stolzierte'],
    'ind.pret.2.sg': ['stolziertest'], 'ind.pret.3.pl': ['stolzierten'],
  } } })
})

it.each([['buk', 'backte'], ['backte', 'buk']])('retains all summary alternatives for bare forms in either order', (...alternatives) => {
  const result = german.fromWiktextract({
    lang_code: 'de', word: 'backen', pos: 'verb', senses: [{}],
    head_templates: [{ expansion: 'past tense buk or backte' }],
    forms: alternatives.map(form => ({ form, tags: ['past', 'singular'] })),
  })
  expect(result).toMatchObject({ lexeme: { forms: {
    'ind.pret.1.sg': ['buk', 'backte'], 'ind.pret.3.sg': ['buk', 'backte'],
  } } })
})