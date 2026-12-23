import { readFileSync } from 'node:fs'
import { expect, it } from 'vitest'
import {
  generateInflectedForms, type InflectedFormRequest, type InflectedFormResult, type InflectedFormSelection,
} from '../src/core/grammar'
import { languagePack, lexiconDirectory, mergeLexemes, type Lexeme } from '../src/core/lexicon'
import { makeLexeme } from './fixtures'

function extracted(language: string, word: string, senses: object[], forms: object[] = []) {
  const result = languagePack(language)!.fromWiktextract({ lang_code: language, word, pos: 'verb', senses, forms })
  if (result.kind !== 'kept') throw Error(result.kind)
  return result.lexeme
}

function snapshot(lexeme: Lexeme): InflectedFormRequest {
  return {
    language: lexeme.id.split(':')[0]!, lexemeId: lexeme.id,
    link: { type: 'noteLinked', id: 'link', timestamp: '2026-01-01T00:00:00.000Z', schemaVersion: 1,
      noteId: 'note', side: 'target', via: 'person', lexemeId: lexeme.id },
    saved: { lexeme, version: '1', inLexicon: false },
  }
}

function published(id: string, shard: string): Lexeme {
  const directory = 'public/lexicon/' + id.split(':')[0]
  const { version } = JSON.parse(readFileSync(directory + '/manifest.json', 'utf8'))
  const path = directory + '/' + lexiconDirectory(version) + '/' + shard + '.json'
  const words: Lexeme[] = JSON.parse(readFileSync(path, 'utf8'))
  return words.find(word => word.id === id)!
}

function results(word: Lexeme, selections?: InflectedFormSelection[]): InflectedFormResult[] {
  const result = generateInflectedForms({ ...snapshot(word), selections })
  if (result.status !== 'ready') throw Error(result.status)
  return result.results
}

function verb(...keys: string[]): InflectedFormSelection[] {
  return keys.map(features => ({ kind: 'conjugation', features }))
}

it('generates German pluperfect and future I independently of missing evidence', () => {
  const keys = ['1.sg', '2.sg', '3.sg', '1.pl', '2.pl', '3.pl']
  const choices = verb(...keys.map(key => 'ind.plup.' + key), ...keys.map(key => 'ind.fut1.' + key))
  const gehen = makeLexeme({ id: 'de:gehen:verb', lemma: 'gehen', pos: 'verb', tags: ['aux:sein'], forms: { 'ptcp.past': ['gegangen'] } })
  expect(results(gehen, choices)).toMatchObject([
    ...['war', 'warst', 'war', 'waren', 'wart', 'waren'].map(aux => ({ answers: [aux + ' gegangen'] })),
    ...['werde', 'wirst', 'wird', 'werden', 'werdet', 'werden'].map(aux => ({ answers: [aux + ' gehen'] })),
  ])
  const reflexive = { ...gehen, lemma: 'erholen', tags: ['aux:haben', 'reflexive-only', 'reflexive:acc'], forms: { 'ptcp.past': ['sich erholt'] } }
  expect(results(reflexive, verb('ind.plup.1.sg', 'ind.fut1.1.sg'))).toMatchObject([
    { answers: ['hatte mich erholt'] }, { answers: ['werde mich erholen'] },
  ])
  expect(results({ ...gehen, tags: [], forms: {} }, verb('ind.plup.1.sg', 'ind.fut1.1.sg'))).toMatchObject([
    { reason: 'Auxiliary verb unclear' }, { answers: ['werde gehen'] },
  ])
  expect(results({ ...gehen, forms: {} }, verb('ind.plup.1.sg'))).toMatchObject([{ reason: 'Missing past participle' }])
  expect(results({ ...gehen, tags: ['reflexive'] }, verb('ind.plup.1.sg', 'ind.fut1.1.sg'))).toMatchObject([
    { reason: 'Reflexive use unclear' }, { reason: 'Reflexive use unclear' },
  ])
})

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
  const rouge = makeLexeme({ lemma: 'rouge', pos: 'adj', forms: { pl: ['rouges'] } })
  expect(results(rouge)).toMatchObject([
    { features: 'f.sg', status: 'unavailable' },
    { features: 'm.pl', answers: ['rouges'] },
    { features: 'f.pl', answers: ['rouges'] },
  ])
})

it('elides reflexive pronouns once and keeps them in the answer', () => {
  const word = makeLexeme({ lemma: 'laver', pos: 'verb', tags: ['reflexive'], forms: { 'ind.pres.1.pl': ['lavons'] } })
  expect(results(word, verb('reflexive.ind.pres.1.pl'))).toMatchObject([
    { prompt: 'se laver · présent de l’indicatif · nous ___', answers: ['nous lavons'] },
  ])
  expect(results({ ...word, lemma: 'aimer', forms: { 'ind.pres.1.sg': ['aime'] } }, verb('reflexive.ind.pres.1.sg')))
    .toMatchObject([{ prompt: 's’aimer · présent de l’indicatif · je ___', answers: ['m’aime'] }])
  expect(results(published('fr:fier:verb', 'fi'), verb('reflexive.ind.pres.1.sg')))
    .toMatchObject([{ answers: ['me fie'] }])
})

it.each([
  ['souvenir', 'so', ['me souviens', 'te souviens', 'se souvient', 'nous souvenons', 'vous souvenez', 'se souviennent']],
  ['repentir', 're-p', ['me repens', 'te repens', 'se repent', 'nous repentons', 'vous repentez', 'se repentent']],
] as const)('keeps the recorded reflexive pronouns for %s', (lemma, shard, expected) => {
  const selections = verb('reflexive.ind.pres.1.sg', 'reflexive.ind.pres.2.sg', 'reflexive.ind.pres.3.sg',
    'reflexive.ind.pres.1.pl', 'reflexive.ind.pres.2.pl', 'reflexive.ind.pres.3.pl')
  expect(results(published('fr:' + lemma + ':verb', shard), selections))
    .toMatchObject(expected.map(answer => ({ answers: [answer] })))
})

it('recognises elided pronouns per variant without matching word prefixes', () => {
  const word = makeLexeme({ lemma: 'aimer', pos: 'verb', tags: ['reflexive'],
    forms: { 'ind.pres.1.sg': ['aime', 'm’aime', "m'aime"], 'ind.pres.2.sg': ['t’aimes'], 'ind.pres.3.sg': ['s’aime'] } })
  expect(results(word, verb('reflexive.ind.pres.1.sg', 'reflexive.ind.pres.2.sg', 'reflexive.ind.pres.3.sg')))
    .toMatchObject([{ answers: ['m’aime', "m'aime"] }, { answers: ['t’aimes'] }, { answers: ['s’aime'] }])
  expect(results({ ...word, lemma: 'servir', forms: { 'ind.pres.3.sg': ['sert'] } }, verb('reflexive.ind.pres.3.sg')))
    .toMatchObject([{ answers: ['se sert'] }])
})

it('keeps already reflexive answers out of plain French questions on older saved copies', () => {
  const saved = published('fr:souvenir:verb', 'so')
  const word = { ...saved, tags: ['reflexive', 'aux:etre'] }
  expect(results(word, verb('ind.pres.1.sg', 'reflexive.ind.pres.1.sg'))).toMatchObject([
    { status: 'unavailable' }, { answers: ['me souviens'] },
  ])
  const mixed = makeLexeme({ lemma: 'abonner', pos: 'verb', tags: ['reflexive'],
    forms: { 'ind.pres.1.sg': ['abonne', "m'abonne"] } })
  expect(results(mixed, verb('ind.pres.1.sg'))).toMatchObject([{ subject: 'j’', answers: ['abonne'] }])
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
  const mixed = extracted('de', 'machen', [{ tags: ['transitive'] }, { tags: ['reflexive'] }])
  expect(mixed.tags).toContain('plain-use')
  const word = { ...mixed, tags: [...mixed.tags, 'aux:haben'], forms: published(mixed.id, 'ma-c').forms }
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

it('includes the required pronoun after the finite verb in every tense of sich erholen', () => {
  const saved = published('de:erholen:verb', 'er-h')
  const word = extracted('de', 'erholen', [
    { tags: ['reflexive', 'weak'], examples: [{ text: 'Ich erhole mich von einer anstrengenden Reise.' }] },
  ], [
    { form: 'erhole', tags: ['first-person', 'indicative', 'present', 'singular'] },
    { form: 'haben', tags: ['auxiliary'] },
  ])
  expect(word.tags).toEqual(expect.arrayContaining(['reflexive-only', 'reflexive:acc']))
  const forms = results({ ...word, forms: saved.forms })
  expect(forms[0]).toMatchObject({ prompt: 'sich erholen · Präsens · ich ___' })
  expect(forms).toMatchObject([
    'erhole mich', 'erholst dich', 'erholt sich', 'erholen uns', 'erholt euch', 'erholen sich',
    'erholte mich', 'erholtest dich', 'erholte sich', 'erholten uns', 'erholtet euch', 'erholten sich',
    'habe mich erholt', 'hast dich erholt', 'hat sich erholt', 'haben uns erholt', 'habt euch erholt', 'haben sich erholt',
    'hatte mich erholt', 'hattest dich erholt', 'hatte sich erholt', 'hatten uns erholt', 'hattet euch erholt', 'hatten sich erholt',
    'werde mich erholen', 'wirst dich erholen', 'wird sich erholen', 'werden uns erholen', 'werdet euch erholen', 'werden sich erholen',
  ].map(answer => ({ answers: [answer] })))
})

it('withholds uncertain German reflexive answers and preserves independent gaps', () => {
  const choices = verb('ind.pres.1.sg', 'ind.pret.1.sg', 'ind.perf.1.sg')
  const saved = published('de:erholen:verb', 'er-h')
  const unclear = choices.map(selection => ({ ...selection, status: 'unavailable', reason: 'Reflexive use unclear' }))
  for (const tags of [['reflexive'], ['reflexive', 'reflexive-only'],
    ['reflexive', 'reflexive-only', 'reflexive:acc', 'reflexive:dat']]) {
    expect(results({ ...saved, tags }, choices)).toEqual(unclear)
  }
  const word = extracted('de', 'schämen', [{ tags: ['reflexive', 'accusative'] }])
  expect(results({ ...word, forms: published(word.id, 'sc-h').forms }, choices)).toMatchObject([
    { answers: ['schäme mich'] }, { answers: ['schämte mich'] }, { reason: 'Auxiliary verb unclear' },
  ])
})

it('uses dative reflexives before a separated particle and a participle', () => {
  const word = extracted('de', 'vorstellen', [{ tags: ['reflexive', 'dative'] }], [
    { form: 'stelle vor', tags: ['first-person', 'present', 'singular'] },
    { form: 'vorstelle', tags: ['first-person', 'present', 'singular'] },
    { form: 'vorgestellt', tags: ['past', 'participle'] },
    { form: 'haben', tags: ['auxiliary'] },
  ])
  expect(results(word, verb('ind.pres.1.sg', 'ind.perf.2.sg'))).toMatchObject([
    { answers: ['stelle mir vor'] }, { answers: ['hast dir vorgestellt'] },
  ])
})

it('preserves evidence across merged senses and rejects unrelated pronoun examples', () => {
  const only = extracted('de', 'testen', [{ tags: ['reflexive'], examples: [{ text: 'Ich freue mich.' }] }],
    [{ form: 'teste', tags: ['first-person', 'present', 'singular'] }])
  expect(only.tags).toContain('reflexive-only')
  expect(only.tags).not.toContain('reflexive:acc')
  const plain = extracted('de', 'testen', [{ tags: ['transitive'] }])
  for (const merged of [mergeLexemes(only, plain), mergeLexemes(plain, only)]) {
    expect(merged.tags).not.toContain('reflexive-only')
    expect(merged.tags).toContain('plain-use')
  }
})

it('distinguishes French reflexive infinitives from a second conjugation table', () => {
  const forms = [
    { form: 'se souvenir', tags: ['infinitive', 'reflexive'] },
    { form: 'me souviens', tags: ['first-person', 'present', 'indicative', 'singular', 'reflexive'] },
  ]
  const word = extracted('fr', 'souvenir', [{ tags: ['pronominal'] }], forms)
  expect(word.tags).toContain('reflexive-only')
  expect(results(word)).toHaveLength(6)
  expect(results(word)[0]).toMatchObject({ features: 'reflexive.ind.pres.1.sg', answers: ['me souviens'] })
  const mixed = extracted('fr', 'laver', [{}, { tags: ['reflexive'] }], [
    { form: 'se laver', tags: ['infinitive', 'reflexive'] },
    { form: 'laver', tags: ['infinitive'] },
  ])
  expect(mixed.tags).toEqual(['reflexive'])
})

it('separates elided French forms even without reflexive tags', () => {
  const tags = ['first-person', 'present', 'indicative', 'singular']
  const forms = [
    { form: "s'abonner", tags: ['infinitive'] },
    { form: "m'abonne", tags },
  ]
  const only = extracted('fr', 'abonner', [], forms)
  expect(only.tags).toContain('reflexive-only')
  expect(results(only)[0]).toMatchObject({ answers: ["m'abonne"] })
  const both = extracted('fr', 'abonner', [], [...forms, { form: 'abonne', tags }])
  expect(both.tags).toEqual(['reflexive'])
  expect(both.forms['ind.pres.1.sg']).toEqual(['abonne'])
})

it('accepts one German main-clause pronoun in the recorded sputen paradigm', () => {
  const saved = published('de:sputen:verb', 'sp-u')
  const word = { ...saved, tags: [...saved.tags, 'reflexive-only', 'reflexive:acc'] }
  expect(results(word)).toMatchObject([
    'spute mich', 'sputest dich', 'sputet sich', 'sputen uns', 'sputet euch', 'sputen sich',
    'sputete mich', 'sputetest dich', 'sputete sich', 'sputeten uns', 'sputetet euch', 'sputeten sich',
    'habe mich gesputet', 'hast dich gesputet', 'hat sich gesputet',
    'haben uns gesputet', 'habt euch gesputet', 'haben sich gesputet',
    'hatte mich gesputet', 'hattest dich gesputet', 'hatte sich gesputet', 'hatten uns gesputet', 'hattet euch gesputet', 'hatten sich gesputet',
    'werde mich sputen', 'wirst dich sputen', 'wird sich sputen', 'werden uns sputen', 'werdet euch sputen', 'werden sich sputen',
  ].map(answer => ({ answers: [answer] })))
  const subordinate = { ...word, forms: { 'ind.pres.1.sg': ['mich spute'] } }
  expect(results(subordinate, verb('ind.pres.1.sg'))).toMatchObject([{ status: 'unavailable' }])
})

it('extracts German reflexive case from recorded finite forms', () => {
  const saved = published('de:sputen:verb', 'sp-u')
  const forms = saved.forms['ind.pres.1.sg']!.map(form => ({ form, tags: ['first-person', 'present', 'singular'] }))
  const word = extracted('de', 'sputen', [{ tags: ['reflexive'] }], forms)
  expect(word.tags).toEqual(expect.arrayContaining(['reflexive-only', 'reflexive:acc']))
})
