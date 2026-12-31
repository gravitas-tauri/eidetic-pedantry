import { expect, it } from 'vitest'
import { LexiconBuilder, languagePack, matchesWord, mergeLexemes, validGrammar, validLexemeId } from '../src/core/lexicon'
import { adjectiveForms, german } from '../src/core/grammar/de'
import { readJsonBackup, writeJsonBackup } from '../src/infra/importExport/json'
import { reduceEvents } from '../src/core/events'
import { createFsrsScheduler } from '../src/infra/scheduler/fsrs'
import { makeDeckEvent, makeLexeme, makeNoteEvents } from './fixtures'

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
  expect(query).toEqual({ kind: 'word', lemma: 'Häuser', hints: { pos: 'noun', plural: true, alternatives: 'feminine-or-plural' } })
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

it('recognises predicative adjectives and impersonal verb forms', () => {
  expect(german.fromWiktextract({ lang_code: 'de', word: 'schön', pos: 'adj', forms: [
    { form: 'schön', tags: ['predicative'] },
    { form: 'schöner', tags: ['comparative'] },
    { form: 'schöner', tags: ['comparative', 'predicative'] },
  ] })).toMatchObject({ kind: 'kept', unmapped: [] })
  expect(german.fromWiktextract({ lang_code: 'de', word: 'schön', pos: 'adj', forms: [
    { form: 'schönlich', tags: ['predicative'] },
  ] })).toMatchObject({ kind: 'kept', unmapped: ['adj: predicative'] })
  expect(german.fromWiktextract({ lang_code: 'de', word: 'schön', pos: 'adj', forms: [
    { form: 'schönlicher', tags: ['comparative', 'predicative'] },
  ] })).toMatchObject({ kind: 'kept', unmapped: ['adj: comparative predicative'] })

  const hagelt = german.fromWiktextract({ lang_code: 'de', word: 'hageln', pos: 'verb', senses: [{}], forms: [
    { form: 'es hagelt', tags: ['impersonal', 'present', 'singular', 'third-person'] },
  ] })
  expect(hagelt).toMatchObject({
    kind: 'kept',
    lexeme: { forms: { 'ind.pres.3.sg': ['es hagelt'] }, tags: ['impersonal:pres'] },
  })
  if (hagelt.kind === 'kept') {
    expect(german.inflectedForms(hagelt.lexeme).find(result => result.features === 'ind.pres.3.sg'))
      .toMatchObject({ answers: ['hagelt'], subject: 'es' })
  }
  const trifft = german.fromWiktextract({ lang_code: 'de', word: 'treffen', pos: 'verb', senses: [{}], forms: [
    { form: 'es trifft zu', tags: ['impersonal', 'present'] },
  ] })
  expect(trifft).toMatchObject({
    kind: 'kept',
    lexeme: { forms: { 'ind.pres.3.sg': ['es trifft zu'] } },
  })
})

it('fills reliable principal parts without replacing contradictory forms', () => {
  const stolz = german.fromWiktextract({
    lang_code: 'de', word: 'stolzieren', pos: 'verb', senses: [{}],
    head_templates: [{ name: 'de-verb', expansion: 'stolzieren (weak, past tense stolzierte, past participle stolziert, auxiliary sein)' }],
  })
  expect(stolz).toMatchObject({
    kind: 'kept',
    lexeme: { forms: { 'ind.pret.1.sg': ['stolzierte'], 'ind.pret.3.sg': ['stolzierte'], 'ptcp.past': ['stolziert'] } },
  })

  const kellern = german.fromWiktextract({
    lang_code: 'de', word: 'einkellern', pos: 'verb', senses: [{}],
    head_templates: [{ name: 'de-verb', expansion: 'einkellern (weak, past tense munterte auf, past participle eingekellert, auxiliary haben)' }],
    forms: [{ form: 'kellerte ein', tags: ['past', 'singular', 'third-person'] }],
  })
  expect(kellern).toMatchObject({
    kind: 'kept',
    lexeme: { forms: { 'ind.pret.3.sg': ['kellerte ein'], 'ptcp.past': ['eingekellert'] } },
  })
  expect(kellern).not.toMatchObject({ lexeme: { forms: { 'ind.pret.1.sg': ['munterte auf'] } } })

  const backen = german.fromWiktextract({
    lang_code: 'de', word: 'backen', pos: 'verb', senses: [{}],
    head_templates: [{ name: 'de-verb', expansion: 'backen (past tense buk or backte, past participle gebacken, auxiliary haben)' }],
  })
  expect(backen).toMatchObject({
    kind: 'kept',
    lexeme: { forms: { 'ind.pret.1.sg': ['buk', 'backte'], 'ind.pret.3.sg': ['buk', 'backte'], 'ptcp.past': ['gebacken'] } },
  })

  const conflicting = german.fromWiktextract({
    lang_code: 'de', word: 'backen', pos: 'verb', senses: [{}],
    head_templates: [
      { name: 'de-verb', expansion: 'backen (past tense buk)' },
      { name: 'de-verb', expansion: 'backen (past tense backte)' },
    ],
  })
  expect(conflicting).toMatchObject({ kind: 'kept', lexeme: { forms: {} } })
})

it('removes proscribed forms and keeps valid alternatives in either merge order', () => {
  const valid = german.fromWiktextract({
    lang_code: 'de', word: 'liken', pos: 'verb', senses: [{}],
    forms: [{ form: 'likete', tags: ['past', 'singular', 'third-person'] }, { form: 'likte', tags: ['past', 'singular', 'third-person'] }],
  })
  const proscribed = german.fromWiktextract({
    lang_code: 'de', word: 'liken', pos: 'verb', senses: [{}],
    forms: [{ form: 'likete', tags: ['proscribed', 'past', 'singular', 'third-person'] }],
  })
  if (valid.kind !== 'kept' || proscribed.kind !== 'kept') throw new Error('Expected German verbs')
  const forward = mergeLexemes(valid.lexeme, proscribed.lexeme)
  const reverse = mergeLexemes(proscribed.lexeme, valid.lexeme)
  expect(forward.forms['ind.pret.3.sg']).toEqual(['likte'])
  expect(reverse.forms['ind.pret.3.sg']).toEqual(['likte'])
  expect(mergeLexemes(forward, valid.lexeme).forms['ind.pret.3.sg']).toEqual(['likte'])

  const bare = german.fromWiktextract({
    lang_code: 'de', word: 'liken', pos: 'verb', senses: [{}],
    forms: [
      { form: 'likete', tags: ['past', 'singular', 'proscribed'] },
      { form: 'likete', tags: ['past', 'singular', 'third-person'] },
      { form: 'likte', tags: ['past', 'singular', 'third-person'] },
    ],
  })
  if (bare.kind !== 'kept') throw new Error('Expected a German verb')
  expect(bare.lexeme.forms['ind.pret.3.sg']).toEqual(['likte'])
})

it('withholds bare proscribed past forms across records and repeated merges', () => {
  const ban = german.fromWiktextract({ lang_code: 'de', word: 'liken', pos: 'verb', senses: [{}], forms: [
    { form: 'likete', tags: ['past', 'singular', 'proscribed'] },
  ] })
  const table = german.fromWiktextract({ lang_code: 'de', word: 'liken', pos: 'verb', senses: [{}], forms: [
    { form: 'likete', tags: ['past', 'singular', 'third-person'] },
    { form: 'likte', tags: ['past', 'singular', 'third-person'] },
    { form: 'likete', tags: ['present', 'singular', 'third-person'] },
    { form: 'likete', tags: ['past', 'participle'] },
    { form: 'likete', tags: ['past', 'plural', 'third-person'] },
  ] })
  if (ban.kind !== 'kept' || table.kind !== 'kept') throw new Error('Expected German verbs')
  expect(ban.unmapped).toContain('proscribed conflict: verb: likete')
  for (const entries of [[ban.lexeme, table.lexeme, table.lexeme], [table.lexeme, ban.lexeme, table.lexeme]]) {
    const builder = new LexiconBuilder()
    for (const entry of entries) builder.add(entry)
    const [word] = builder.lexemes()
    expect(word?.forms['ind.pret.3.sg']).toEqual(['likte'])
    expect(word?.forms['ind.pres.3.sg']).toEqual(['likete'])
    expect(word?.forms['ptcp.past']).toEqual(['likete'])
    expect(word?.forms['ind.pret.3.pl']).toEqual(['likete'])
    expect(word?.tags.some(tag => tag.startsWith('proscribed:'))).toBe(false)
  }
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

it('generates strong, weak and mixed endings from independent stems for each degree', () => {
  const word = makeLexeme({
    id: 'de:gut:adj', lemma: 'gut', pos: 'adj',
    forms: { stem: ['gut'], 'comp.stem': ['besser'], 'sup.stem': ['best'], comp: ['besser'], sup: ['am besten'] },
  })
  const forms = adjectiveForms(word)
  expect(Object.keys(forms)).toHaveLength(3 * 48 + 2)
  expect(forms).toMatchObject({
    'strong.nom.m.sg': ['guter'], 'strong.acc.n.sg': ['gutes'], 'strong.gen.f.sg': ['guter'],
    'weak.gen.m.sg': ['des guten'], 'weak.dat.pl': ['den guten'],
    'mixed.nom.n.sg': ['ein gutes'], 'mixed.acc.pl': ['guten', 'keine guten'],
    'comp.weak.dat.f.sg': ['der besseren'], 'sup.strong.dat.m.sg': ['bestem'],
    'sup.mixed.gen.pl': ['besten', 'keiner besten'], comp: ['besser'], sup: ['am besten'],
  })
  expect(word.forms.stem).toEqual(['gut'])
})

function adjectiveTable() {
  const forms: { form: string; tags: string[] }[] = []
  const cases = ['nominative', 'accusative', 'dative', 'genitive']
  const columns = ['masculine', 'feminine', 'neuter', 'plural']
  const rows = {
    strong: [
      'großer,große,großes,große', 'großen,große,großes,große',
      'großem,großer,großem,großen', 'großen,großer,großen,großer',
    ],
    weak: [
      'der große,die große,das große,die großen', 'den großen,die große,das große,die großen',
      'dem großen,der großen,dem großen,den großen', 'des großen,der großen,des großen,der großen',
    ],
    mixed: [
      'ein großer,eine große,ein großes,großen', 'einen großen,eine große,ein großes,großen',
      'einem großen,einer großen,einem großen,großen', 'eines großen,einer großen,eines großen,großen',
    ],
  }
  for (const [declension, table] of Object.entries(rows)) {
    table.forEach((row, i) => row.split(',').forEach((form, j) => {
      const tags = [declension, cases[i]!, columns[j]!]
      if (j < 3) tags.push('singular')
      forms.push({ form, tags }, { form: form.replace('ß', 'ss'), tags })
    }))
  }
  forms.push({ form: 'größere', tags: ['comparative', 'strong', 'nominative', 'feminine', 'singular'] })
  return forms
}

function buildAdjective(...entries: ReturnType<typeof adjectiveTable>[]) {
  const builder = new LexiconBuilder()
  for (const forms of entries) {
    const result = german.fromWiktextract({ lang_code: 'de', word: 'groß', pos: 'adj', forms })
    if (result.kind !== 'kept') throw new Error('Expected a German adjective')
    builder.add(result.lexeme)
  }
  const words = builder.lexemes()
  expect(words).toHaveLength(1)
  return words[0]!
}

it('preserves regular and exceptional forms when merging a complete table and a partial variant in either order', () => {
  const table = adjectiveTable().filter(({ form }) => !form.includes('ss'))
  const variant = [{ form: 'grosser', tags: ['strong', 'nominative', 'masculine', 'singular'] }]
  const key = 'strong.nom.m.sg'
  expect(adjectiveForms(buildAdjective(table, variant))[key]).toEqual(['großer', 'grosser'])
  expect(adjectiveForms(buildAdjective(variant, table))[key]).toEqual(['grosser', 'großer'])
})

it('compacts complete German tables, preserving spelling variants, exceptions and partial degrees', () => {
  const word = buildAdjective(adjectiveTable())
  expect(word.forms).toEqual({
    stem: ['groß', 'gross'],
    'mixed.nom.pl': ['großen', 'grossen'], 'mixed.acc.pl': ['großen', 'grossen'],
    'mixed.dat.pl': ['großen', 'grossen'], 'mixed.gen.pl': ['großen', 'grossen'],
    'comp.strong.nom.f.sg': ['größere'],
  })
  const expanded = adjectiveForms(word)
  expect(expanded['weak.dat.f.sg']).toEqual(['der großen', 'der grossen'])
  expect(expanded['mixed.dat.pl']).toEqual(['großen', 'grossen'])
  expect(expanded['comp.strong.nom.f.sg']).toEqual(['größere'])
  expect(expanded['comp.weak.nom.f.sg']).toBeUndefined()
})
