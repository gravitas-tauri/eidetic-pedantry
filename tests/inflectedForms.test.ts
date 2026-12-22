import { readFileSync } from 'node:fs'
import { expect, it } from 'vitest'
import { generateInflectedForms, type InflectedFormRequest, type InflectedFormSelection } from '../src/core/grammar'
import type { Lexeme } from '../src/core/lexicon'
import { makeLexeme } from './fixtures'

function snapshot(lexeme: Lexeme): InflectedFormRequest {
  return {
    language: lexeme.id.split(':')[0]!, lexemeId: lexeme.id,
    link: { type: 'noteLinked', id: 'link', timestamp: '2026-01-01T00:00:00.000Z', schemaVersion: 1,
      noteId: 'note', side: 'target', via: 'person', lexemeId: lexeme.id },
    saved: { lexeme, version: '1', inLexicon: false },
  }
}

function published(id: string, shard: string): Lexeme {
  const path = 'public/lexicon/' + id.split(':')[0] + '/2026-10-01/' + shard + '.json'
  const words: Lexeme[] = JSON.parse(readFileSync(path, 'utf8'))
  return words.find(word => word.id === id)!
}

function results(word: Lexeme, selections?: InflectedFormSelection[]) {
  const result = generateInflectedForms({ ...snapshot(word), selections })
  if (result.status !== 'ready') throw Error(result.status)
  return result.results
}

function verb(...keys: string[]): InflectedFormSelection[] {
  return keys.map(features => ({ kind: 'conjugation', features }))
}

it('uses the six shipped avoir forms in pack order for plain and compound questions', () => {
  const avoir = published('fr:avoir:verb', 'av')
  const manger = published('fr:manger:verb', 'ma-n')
  const order = ['3.pl', '2.pl', '1.pl', '3.sg', '2.sg', '1.sg', '1.pl']
  const choices = verb(...order.map(key => 'ind.pres.' + key))
  const expected = [
    ['j’___', 'ai'], ['tu ___', 'as'], ['il ___', 'a'],
    ['nous ___', 'avons'], ['vous ___', 'avez'], ['ils ___', 'ont'],
  ]
  Object.freeze(avoir.forms['ind.pres.1.pl']!)
  Object.freeze(choices)
  const plain = results(avoir, choices)
  expect(results(avoir, choices)).toEqual(plain)
  expect(plain).toMatchObject(expected.map(([blank, answer]) => ({
    prompt: 'avoir · présent de l’indicatif · ' + blank, answers: [answer],
  })))
  expect(results(manger, verb(...order.map(key => 'ind.pc.' + key)))).toMatchObject(
    expected.map(([blank, answer]) => ({ prompt: 'manger · passé composé · ' + blank, answers: [answer + ' mangé'] })))
  expect(results(manger, [])).toEqual([])
})

it('rejects stale links, unavailable copies and wrong languages before selecting a pack', () => {
  const request = snapshot(makeLexeme())
  for (const change of [{ link: undefined }, { saved: undefined }, { language: 'de' },
    { lexemeId: 'fr:other:verb' }, { saved: snapshot(makeLexeme({ lemma: 'chat' })).saved }]) {
    expect(generateInflectedForms({ ...request, ...change }).status).toBe('linked-word-unavailable')
  }
  expect(generateInflectedForms(snapshot(makeLexeme({ id: 'xx:test:noun' }))).status).toBe('unsupported')
})

it('keeps article and plural evidence independent', () => {
  const word = makeLexeme({ lemma: 'travail', gender: 'm', forms: { pl: ['travaux', ' ', 'travails', 'travaux'] } })
  expect(results(word)).toMatchObject([{ answers: ['le'] }, { answers: ['travaux', 'travails'] }])
  expect(results({ ...word, tags: ['plural-only'] })).toEqual([])
  expect(results(makeLexeme({ lemma: 'héros', forms: { pl: ['héros'] } }))).toMatchObject([
    { reason: 'Initial sound unclear' }, { answers: ['héros'] },
  ])
  expect(results(makeLexeme({ lemma: 'élève', gender: 'mf', forms: {} }))).toMatchObject([
    { answers: ['l’'] }, { reason: 'Missing form' },
  ])
  expect(results(makeLexeme({ lemma: 'collègue', gender: 'mf' }))[0]).toMatchObject({ answers: ['le', 'la'] })
})

it('shares adjective plurals and honours specific agreement', () => {
  expect(results(makeLexeme({ lemma: 'heureux', pos: 'adj', forms: { 'f.pl': ['heureuses'] } }))[2])
    .toMatchObject({ answers: ['heureuses'] })
  expect(results(makeLexeme({ pos: 'adj', forms: { pl: ['rouges'] } })).slice(1))
    .toMatchObject([{ answers: ['rouges'] }, { answers: ['rouges'] }])
})

it('elides reflexive pronouns once and keeps them in the answer', () => {
  const word = makeLexeme({ lemma: 'laver', pos: 'verb', tags: ['reflexive'], forms: { 'ind.pres.1.pl': ['lavons'] } })
  expect(results(word, verb('reflexive.ind.pres.1.pl'))).toMatchObject([
    { prompt: 'se laver · présent de l’indicatif · nous ___', answers: ['nous lavons'] },
  ])
  expect(results({ ...word, lemma: 'aimer', forms: { 'ind.pres.1.sg': ['aime'] } }, verb('reflexive.ind.pres.1.sg')))
    .toMatchObject([{ prompt: 's’aimer · présent de l’indicatif · je ___', answers: ['m’aime'] }])
  expect(results(published('fr:fier:verb', 'fi'))[0]).toMatchObject({ answers: ['me fie'] })
})

it('distinguishes unsupported compounds from incomplete ones and preserves present questions', () => {
  const word = makeLexeme({ lemma: 'aller', pos: 'verb', forms: { 'ind.pres.1.sg': ['vais'] } })
  const choices = verb('ind.pc.1.sg', 'ind.pres.1.sg')
  for (const tags of [[], ['aux:avoir', 'aux:etre'], ['aux:avoir'], ['aux:etre']]) {
    const expected = tags.length !== 1 ? { reason: 'Auxiliary verb unclear' }
      : tags[0] === 'aux:etre' ? { status: 'unsupported' } : { reason: 'Missing past participle' }
    expect(results({ ...word, tags }, choices)).toMatchObject([{ answers: ['vais'] }, expected])
  }
})

it('distinguishes German articles, case forms and compact or explicit agreement', () => {
  const haus = results(published('de:Haus:noun:n', 'ha-u'))
  expect(haus).toContainEqual(expect.objectContaining({ features: 'def.dat.sg', answers: ['dem'] }))
  expect(haus).toContainEqual(expect.objectContaining({ features: 'dat.pl', answers: ['Häusern'] }))
  const gut = published('de:gut:adj', 'gu')
  const slot = [{ kind: 'agreement', features: 'weak.dat.pl' }] satisfies InflectedFormSelection[]
  expect(results(gut, slot)).toMatchObject([{ prompt: 'gut · schwach · Dativ Plural', answers: ['den guten'] }])
  expect(results({ ...gut, forms: { 'weak.dat.pl': ['explicit'] } }, slot)).toMatchObject([{ answers: ['explicit'] }])
})

it('keeps equal spellings distinct across refreshes and resolves both German auxiliaries', () => {
  const word = published('de:machen:verb', 'ma-c')
  const choices = verb('ind.pres.1.pl', 'ind.pres.3.pl', 'ind.perf.1.sg')
  expect(results(word, choices)).toMatchObject([
    { features: 'ind.pres.1.pl', answers: ['machen'] }, { features: 'ind.pres.3.pl', answers: ['machen'] },
    { answers: ['habe gemacht'] },
  ])
  const refreshed = { ...word, tags: ['aux:sein', 'aux:haben'], forms: { ...word.forms, 'ind.pres.1.pl': ['variant'] } }
  expect(results(refreshed, choices)).toMatchObject([
    { features: 'ind.pres.1.pl', answers: ['variant'] }, { answers: ['machen'] }, { reason: 'Auxiliary verb unclear' },
  ])
  expect(results(published('de:gehen:verb', 'ge-h'), verb('ind.pret.1.sg', 'ind.perf.1.sg')))
    .toMatchObject([{ answers: ['ging'] }, { answers: ['bin gegangen'] }])
})
