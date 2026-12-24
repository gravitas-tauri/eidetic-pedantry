import { cleanFrench } from '../src/core/grammar/fr/clean'
import { fromWiktextract, adjectiveFeatureKey, verbFeatureKey } from '../src/core/grammar/fr/wiktextract'
import { describe, expect, it } from 'vitest'
import {
  classifyCoverage,
  cleaningRules,
  diffLexicons,
  lemmaKey,
  lexiconFileName,
  LexiconBuilder,
  mergeLexemes,
  normaliseLemma,
  partitionLexemes,
  rankCandidates,
  serialiseLexemes,
  type CleanedText,
} from '../src/core/lexicon'
import { makeLexeme } from './fixtures'

const noun = (word: string, gender: string, forms: object[] = [], extra: object = {}) => ({
  word, pos: 'noun', lang_code: 'fr', senses: [{ glosses: ['…'] }],
  head_templates: [{ name: 'fr-noun', args: { 1: gender }, expansion: word }], forms, ...extra,
})

const produire = {
  word: 'produire', pos: 'verb', lang_code: 'fr',
  senses: [{ tags: ['transitive'] }, { tags: ['reflexive'] }],
  categories: ['French irregular verbs', 'French third group verbs'],
  forms: [
    { form: 'fr-conj-auto', tags: ['inflection-template'] },
    { form: 'produire', tags: ['infinitive'] },
    { form: 'avoir + past participle', tags: ['infinitive', 'multiword-construction'] },
    { form: 'produisant', tags: ['gerund', 'participle', 'present'] },
    { form: 'produit', tags: ['participle', 'past'] },
    { form: 'produisons', tags: ['first-person', 'indicative', 'plural', 'present'] },
    { form: 'produisis', tags: ['first-person', 'historic', 'indicative', 'past', 'singular'] },
    { form: 'produirait', tags: ['conditional', 'singular', 'third-person'] },
    { form: 'produise', tags: ['first-person', 'present', 'singular', 'subjunctive'] },
    { form: 'produisez', tags: ['imperative', 'plural', 'second-person'] },
    { form: 'present indicative of avoir + past participle', tags: ['indicative', 'multiword-construction', 'perfect', 'present'] },
    { form: 'produisassions', tags: ['first-person', 'plural', 'subjunctive', 'dialectal'] },
  ],
}

describe('fromWiktextract', () => {
  it('drops slash-delimited pronunciations with ordinary letters and preserves spelling order', () => {
    const tags = ['second-person', 'indicative', 'present', 'plural']
    expect(fromWiktextract({
      word: 'asseoir', pos: 'verb', lang_code: 'fr', senses: [{}],
      forms: ['assoyez', 'asseyez', '/a.swa.je/'].map(form => ({ form, tags, source: 'conjugation' })),
    }, 'fr')).toMatchObject({
      kind: 'kept',
      lexeme: { forms: { 'ind.pres.2.pl': ['assoyez', 'asseyez'] } },
    })
  })

  it('keeps written conjugations with IPA metadata and skips transcriptions supplied as forms', () => {
    const forms = ['indicative', 'subjunctive'].flatMap(mood => {
      const tags = ['first-person', mood, 'present', 'singular']
      return ['mange', 'mɑ̃ʒ', '/mɑ̃ʒ/'].map(form => ({ form, tags, source: 'conjugation' }))
    })
    expect(fromWiktextract({
      word: 'manger', pos: 'verb', lang_code: 'fr', senses: [{}],
      forms: [
        ...forms,
        { form: 'mange', ipa: '/mɑ̃ʒ/', tags: ['third-person', 'indicative', 'present', 'singular'], source: 'conjugation' },
        { form: 'mangé', tags: ['participle', 'past'] },
      ],
    }, 'fr')).toMatchObject({
      kind: 'kept',
      lexeme: { forms: {
        'ind.pres.1.sg': ['mange'], 'sub.pres.1.sg': ['mange'], 'ind.pres.3.sg': ['mange'],
        'ptcp.past': ['mangé'],
      } },
    })
  })

  it('uses another person of pouvoir to identify the pronunciation of peux', () => {
    const tags = ['first-person', 'indicative', 'present', 'singular']
    const source = 'conjugation'
    expect(fromWiktextract({
      word: 'pouvoir', pos: 'verb', lang_code: 'fr', senses: [{}],
      forms: [
        { form: 'peux', tags, source },
        { form: 'pø', tags: [...tags].reverse(), source },
        { form: 'peux', ipa: '/pø/', tags: ['second-person', 'indicative', 'present', 'singular'], source },
      ],
    }, 'fr')).toMatchObject({
      kind: 'kept', lexeme: { forms: { 'ind.pres.1.sg': ['peux'], 'ind.pres.2.sg': ['peux'] } },
    })
  })

  it('requires a different spelling in the same group and protects explicit spellings', () => {
    const tags = ['third-person', 'indicative', 'present', 'singular']
    const source = 'conjugation'
    const forms = (values: string[]) => fromWiktextract({
      word: 'aller', pos: 'verb', lang_code: 'fr', senses: [{}],
      forms: [
        ...values.map(form => ({ form, tags, source })),
        ...['va', 'vas'].map(form => ({ form, ipa: '/va/', tags: ['imperative', 'second-person', 'singular'], source })),
        { form: 'allez', ipa: '/a.le/', tags: ['indicative', 'second-person', 'plural', 'present'], source },
      ],
    }, 'fr')
    expect(forms(['va', 'vas', 'a.le', 'pø'])).toMatchObject({
      lexeme: { forms: { 'ind.pres.3.sg': ['va', 'vas', 'a.le', 'pø'] } },
    })
    expect(forms(['a.le', 'allez'])).toMatchObject({ lexeme: { forms: { 'ind.pres.3.sg': ['allez'] } } })
    expect(forms(['/va/'])).toMatchObject({ lexeme: { forms: { 'ind.pres.3.sg': ['/va/'] } } })
  })

  it('drops slash-delimited pronunciations with ordinary letters and preserves spelling order', () => {
    const tags = ['second-person', 'indicative', 'present', 'plural']
    expect(fromWiktextract({
      word: 'asseoir', pos: 'verb', lang_code: 'fr', senses: [{}],
      forms: ['assoyez', 'asseyez', '/a.swa.je/'].map(form => ({ form, tags, source: 'conjugation' })),
    }, 'fr')).toMatchObject({
      kind: 'kept',
      lexeme: { forms: { 'ind.pres.2.pl': ['assoyez', 'asseyez'] } },
    })
  })

  it('keeps written conjugations with IPA metadata and skips transcriptions supplied as forms', () => {
    const forms = ['indicative', 'subjunctive'].flatMap(mood => {
      const tags = ['first-person', mood, 'present', 'singular']
      return ['mange', 'mɑ̃ʒ', '/mɑ̃ʒ/'].map(form => ({ form, tags, source: 'conjugation' }))
    })
    expect(fromWiktextract({
      word: 'manger', pos: 'verb', lang_code: 'fr', senses: [{}],
      forms: [
        ...forms,
        { form: 'mange', ipa: '/mɑ̃ʒ/', tags: ['third-person', 'indicative', 'present', 'singular'], source: 'conjugation' },
        { form: 'mangé', tags: ['participle', 'past'] },
      ],
    }, 'fr')).toMatchObject({
      kind: 'kept',
      lexeme: { forms: {
        'ind.pres.1.sg': ['mange'], 'sub.pres.1.sg': ['mange'], 'ind.pres.3.sg': ['mange'],
        'ptcp.past': ['mangé'],
      } },
    })
  })

  it('keeps a noun with its gender and plural, and nothing else', () => {
    const record = noun('travail', 'm', [{ form: 'travaux', tags: ['plural'] }, { form: 'travails', tags: ['plural'] }], { etymology_text: '…', sounds: [{ ipa: '/tʁa.vaj/' }] })
    expect(fromWiktextract(record, 'fr')).toEqual({
      kind: 'kept', unmapped: [],
      lexeme: { id: 'fr:travail:noun:m', lemma: 'travail', pos: 'noun', gender: 'm', forms: { pl: ['travaux', 'travails'] }, tags: [] },
    })
  })

  it('gives each gender of a homograph its own ID', () => {
    const ids = ['m', 'f'].map((gender) => {
      const result = fromWiktextract(noun('livre', gender, [{ form: 'livres', tags: ['plural'] }]), 'fr')
      return result.kind === 'kept' ? result.lexeme.id : result.kind
    })
    expect(ids).toEqual(['fr:livre:noun:m', 'fr:livre:noun:f'])
  })

  it('reads invariable, plural-only, either-gender and sense-tagged nouns', () => {
    const lexeme = (record: object) => {
      const result = fromWiktextract(record, 'fr')
      return result.kind === 'kept' ? result.lexeme : result
    }
    expect(lexeme({ ...noun('oasis', 'f'), senses: [{ tags: ['feminine', 'invariable'] }] })).toMatchObject({ gender: 'f', forms: { pl: ['oasis'] } })
    expect(lexeme(noun('gens', 'm-p'))).toMatchObject({ gender: 'm', forms: {}, tags: ['plural-only'] })
    expect(lexeme(noun('arabe', 'mf', [{ form: 'arabes', tags: ['plural'] }]))).toMatchObject({ id: 'fr:arabe:noun:mf', gender: 'mf' })
    expect(lexeme({ word: 'dune', pos: 'noun', lang_code: 'fr', senses: [{ tags: ['feminine'] }] })).toMatchObject({ id: 'fr:dune:noun:f' })
  })

  it('ignores a noun counterpart, which is its own lexeme', () => {
    const result = fromWiktextract(noun('artisan', 'm', [{ form: 'artisane', tags: ['feminine'] }, { form: 'artisans', tags: ['plural'] }, { form: 'artisanes', tags: ['feminine', 'plural'] }]), 'fr')
    expect(result.kind === 'kept' && result.lexeme.forms).toEqual({ pl: ['artisans'] })
  })

  it('keeps simple tenses, participles, auxiliary and flags of a verb, and reports unknown features', () => {
    expect(fromWiktextract(produire, 'fr')).toEqual({
      kind: 'kept',
      lexeme: {
        id: 'fr:produire:verb', lemma: 'produire', pos: 'verb',
        forms: {
          'ptcp.pres': ['produisant'], 'ptcp.past': ['produit'], 'ind.pres.1.pl': ['produisons'], 'ind.phist.1.sg': ['produisis'],
          'cond.pres.3.sg': ['produirait'], 'sub.pres.1.sg': ['produise'], 'imp.pres.2.pl': ['produisez'],
        },
        tags: ['aux:avoir', 'reflexive', 'irregular'],
      },
      unmapped: ['verb: dialectal first-person plural subjunctive'],
    })
  })

  it('keeps the forms of a reflexive-only verb, with their pronouns', () => {
    const fier = {
      word: 'fier', pos: 'verb', lang_code: 'fr', senses: [{ tags: ['pronominal'] }],
      forms: [
        { form: 'se fier', tags: ['infinitive'] },
        { form: "s'être + past participle", tags: ['infinitive', 'multiword-construction'] },
        { form: 'me fie', tags: ['first-person', 'indicative', 'present', 'reflexive', 'singular'] },
        { form: 'nous fions', tags: ['first-person', 'indicative', 'plural', 'present', 'reflexive'] },
        { form: 'se fiant', tags: ['gerund', 'participle', 'present', 'reflexive'] },
        { form: 'fié', tags: ['participle', 'past'] },
        { form: 'fiai', tags: ['alternative', 'first-person', 'historic', 'indicative', 'past', 'singular'] },
        { form: 'nous fiâmes', tags: ['first-person', 'historic', 'indicative', 'past', 'plural', 'reflexive'] },
      ],
    }
    expect(fromWiktextract(fier, 'fr')).toEqual({
      kind: 'kept', unmapped: [],
      lexeme: {
        id: 'fr:fier:verb', lemma: 'fier', pos: 'verb',
        forms: { 'ptcp.past': ['fié'], 'ind.pres.1.sg': ['me fie'], 'ind.pres.1.pl': ['nous fions'], 'ptcp.pres': ['se fiant'], 'ind.phist.1.pl': ['nous fiâmes'] },
        tags: ['reflexive', 'reflexive-only', 'aux:etre'],
      },
    })
  })

  it('ignores the reflexive table of a verb that also has a plain one', () => {
    const chercher = {
      word: 'chercher', pos: 'verb', lang_code: 'fr', senses: [{}],
      forms: [
        { form: 'cherche', tags: ['first-person', 'indicative', 'present', 'singular'] },
        { form: 'se chercher', tags: ['infinitive', 'reflexive'] },
        { form: 'me cherche', tags: ['first-person', 'indicative', 'present', 'reflexive', 'singular'] },
      ],
    }
    expect(fromWiktextract(chercher, 'fr')).toMatchObject({ kind: 'kept', unmapped: [], lexeme: { forms: { 'ind.pres.1.sg': ['cherche'] }, tags: ['reflexive'] } })
  })

  it('keeps adjective forms other than the lemma', () => {
    const record = {
      word: 'beau', pos: 'adj', lang_code: 'fr', senses: [{}],
      forms: [
        { form: 'bel', tags: ['before-vowel', 'masculine', 'singular'] }, { form: 'belle', tags: ['feminine'] },
        { form: 'beaux', tags: ['masculine', 'plural'] }, { form: 'belles', tags: ['feminine', 'plural'] },
        { form: 'beau', tags: ['masculine', 'singular'] }, { form: 'plus beau', tags: ['comparative', 'rare'] },
      ],
    }
    expect(fromWiktextract(record, 'fr')).toEqual({
      kind: 'kept',
      lexeme: { id: 'fr:beau:adj', lemma: 'beau', pos: 'adj', forms: { 'm.sg.vowel': ['bel'], 'f.sg': ['belle'], 'm.pl': ['beaux'], 'f.pl': ['belles'] }, tags: [] },
      unmapped: ['adj: comparative rare'],
    })
  })

  it.each([
    [{ ...noun('Haus', 'n'), lang_code: 'de' }, { kind: 'skipped', reason: 'other-language' }],
    [{ word: 'vite', pos: 'adv', lang_code: 'fr' }, { kind: 'skipped', reason: 'other-part-of-speech' }],
    [{ word: 'Maroc', pos: 'name', lang_code: 'fr' }, { kind: 'skipped', reason: 'other-part-of-speech' }],
    [{ word: 'livre', pos: 'verb', lang_code: 'fr', senses: [{ tags: ['form-of'], form_of: [{ word: 'livrer' }] }] }, { kind: 'skipped', reason: 'inflected-form' }],
    [{ word: 'accusé', pos: 'verb', lang_code: 'fr', head_templates: [{ name: 'fr-past participle' }], senses: [{ tags: ['form-of'], form_of: [{ word: 'accuser' }] }, { glosses: ['marked'] }] }, { kind: 'skipped', reason: 'inflected-form' }],
    [noun('faire partie', 'f'), { kind: 'skipped', reason: 'multi-word' }],
    [{ word: 'chose', pos: 'noun', lang_code: 'fr', senses: [{}] }, { kind: 'skipped', reason: 'missing-noun-class' }],
    [{ title: 'Oasis', redirect: 'oasis' }, { kind: 'skipped', reason: 'not-an-entry' }],
    [{ pos: 'noun', lang_code: 'fr' }, { kind: 'bad', reason: 'no word' }],
    [{ word: 'oasis', lang_code: 'fr' }, { kind: 'bad', reason: 'no part of speech' }],
    [[1, 2], { kind: 'bad', reason: 'not an object' }],
  ])('leaves out %j', (record, expected) => {
    expect(fromWiktextract(record, 'fr')).toEqual(expected)
  })
})

describe('feature keys', () => {
  it.each([
    [['first-person', 'indicative', 'plural', 'present'], 'ind.pres.1.pl'],
    [['imperfect', 'indicative', 'singular', 'third-person'], 'ind.impf.3.sg'],
    [['future', 'indicative', 'plural', 'second-person'], 'ind.fut.2.pl'],
    [['imperfect', 'plural', 'subjunctive', 'third-person'], 'sub.impf.3.pl'],
    [['imperative', 'second-person', 'singular'], 'imp.pres.2.sg'],
    [['participle', 'past'], 'ptcp.past'],
    [['indicative', 'present', 'subjunctive', 'singular', 'first-person'], null],
    [['indicative', 'present', 'first-person'], null],
    [['participle', 'future'], null],
  ])('verb %j is %s', (tags, key) => {
    expect(verbFeatureKey(tags)).toBe(key)
  })

  it.each([
    [['feminine'], 'f.sg'], [['feminine', 'singular'], 'f.sg'], [['masculine', 'plural'], 'm.pl'],
    [['plural'], 'pl'], [['before-vowel', 'masculine', 'singular'], 'm.sg.vowel'], [['before-vowel', 'feminine'], null],
    [['comparative'], 'comp'], [['superlative'], 'sup'], [['feminine', 'superlative'], null], [['feminine', 'obsolete'], null],
  ])('adjective %j is %s', (tags, key) => {
    expect(adjectiveFeatureKey(tags)).toBe(key)
  })
})

describe('lemma keys and file names', () => {
  it('ignores case, accents and ligatures', () => {
    expect(normaliseLemma('Écrire')).toBe('ecrire')
    expect(normaliseLemma('œuvre')).toBe('oeuvre')
    expect(lemmaKey('Écrire', 2)).toBe('ec')
    expect(lemmaKey("aujourd'hui", 3)).toBe('auj')
    expect(lemmaKey('à', 2)).toBe('a_')
    expect(lemmaKey('nord-ouest', 3)).toBe('nor')
  })

  it('uses a third letter only for split files', () => {
    expect(lexiconFileName('reconnaître', new Set())).toBe('re')
    expect(lexiconFileName('reconnaître', new Set(['re']))).toBe('re-c')
    expect(lexiconFileName('ré', new Set(['re']))).toBe('re-_')
  })
})

describe('building a lexicon', () => {
  it('merges entries with the same ID and sorts everything', () => {
    const builder = new LexiconBuilder()
    builder.add(makeLexeme({ lemma: 'travail', gender: 'm', forms: { pl: ['travaux'] }, tags: ['b'] }))
    builder.add(makeLexeme({ lemma: 'oasis' }))
    builder.add(makeLexeme({ lemma: 'travail', gender: 'm', forms: { pl: ['travails', 'travaux'], 'x': ['y'] }, tags: ['a', 'b'] }))
    expect(builder.lexemes()).toEqual([
      { id: 'fr:oasis:noun:f', lemma: 'oasis', pos: 'noun', gender: 'f', forms: { pl: ['oasiss'] }, tags: [] },
      { id: 'fr:travail:noun:m', lemma: 'travail', pos: 'noun', gender: 'm', forms: { pl: ['travaux', 'travails'], x: ['y'] }, tags: ['a', 'b'] },
    ])
  })

  it('refuses to merge different lexemes', () => {
    expect(() => mergeLexemes(makeLexeme({ gender: 'm' }), makeLexeme({ gender: 'f' }))).toThrow('Cannot merge')
  })

  it('writes one lexeme per line', () => {
    expect(serialiseLexemes([makeLexeme(), makeLexeme({ lemma: 'dune' })])).toBe(
      '[\n{"id":"fr:oasis:noun:f","lemma":"oasis","pos":"noun","gender":"f","forms":{"pl":["oasiss"]},"tags":[]},\n'
      + '{"id":"fr:dune:noun:f","lemma":"dune","pos":"noun","gender":"f","forms":{"pl":["dunes"]},"tags":[]}\n]\n')
    expect(serialiseLexemes([])).toBe('[]\n')
  })

  it('splits a file over the limit by the third letter', () => {
    const lexemes = ['ré', 'reculer', 'réduire', 'refaire', 'oasis'].map((lemma) => makeLexeme({ lemma }))
    const { files, split } = partitionLexemes(lexemes, 300)
    expect(split).toEqual(['re'])
    expect([...files.keys()]).toEqual(['oa', 're-_', 're-c', 're-d', 're-f'])
    expect(partitionLexemes(lexemes).split).toEqual([])
  })

  it('reports added, removed and changed lexemes with what changed', () => {
    const before = [makeLexeme({ lemma: 'dune' }), makeLexeme({ lemma: 'oasis', gender: 'm' }), makeLexeme({ lemma: 'plaine', tags: ['a'] })]
    const after = [makeLexeme({ lemma: 'dune' }), makeLexeme({ lemma: 'oasis', gender: 'f' }), makeLexeme({ lemma: 'plaine', forms: { pl: ['plaines', 'x'] } })]
    expect(diffLexicons(before, after)).toEqual({
      added: ['fr:oasis:noun:f'],
      removed: ['fr:oasis:noun:m'],
      changed: [{ id: 'fr:plaine:noun:f', fields: ['tags', 'forms.pl'] }],
    })
  })
})

describe('French cleaning rules', () => {
  it.each<[string, CleanedText]>([
    ["l'oasis (f.)", { kind: 'word', lemma: 'oasis', hints: { gender: 'f', pos: 'noun' } }],
    ['la livre', { kind: 'word', lemma: 'livre', hints: { gender: 'f', pos: 'noun' } }],
    ['le droit', { kind: 'word', lemma: 'droit', hints: { gender: 'm', pos: 'noun' } }],
    ['marocain/marocaine (adj.)', { kind: 'word', lemma: 'marocain', hints: { pos: 'adj' } }],
    ['économique (m./f. adj.)', { kind: 'word', lemma: 'économique', hints: { pos: 'adj' } }],
    ['impérial/impériale / impériaux (m. pl. adj.)', { kind: 'word', lemma: 'impérial', hints: { pos: 'adj' } }],
    ['produire qc', { kind: 'word', lemma: 'produire', hints: { pos: 'verb' } }],
    ['caractériser qn/qc', { kind: 'word', lemma: 'caractériser', hints: { pos: 'verb' } }],
    ['se perdre (dans qc)', { kind: 'word', lemma: 'perdre', hints: { pos: 'verb', reflexive: true } }],
    ["l'artisan (m.) / l'artisane (f.)", { kind: 'word', lemma: 'artisan', hints: { gender: 'm', pos: 'noun' } }],
    ["l'Arabe (m./f.)", { kind: 'word', lemma: 'Arabe', hints: { gender: 'mf', pos: 'noun' } }],
    ['les travaux (m. pl.)', { kind: 'word', lemma: 'travaux', hints: { plural: true, gender: 'm', pos: 'noun' } }],
    ['le nord-ouest', { kind: 'word', lemma: 'nord-ouest', hints: { gender: 'm', pos: 'noun' } }],
    ['marchander', { kind: 'word', lemma: 'marchander', hints: {} }],
    ['L’Atlas (m.)', { kind: 'word', lemma: 'Atlas', hints: { gender: 'm', pos: 'noun' } }],
    ['ne ... pas ... pour autant', { kind: 'not-a-word' }],
    ['faire partie de qc', { kind: 'not-a-word' }],
    ['la justice sociale', { kind: 'not-a-word' }],
    ["l'huile d'argan (f.)", { kind: 'not-a-word' }],
    ['des milliers de (personnes/choses)', { kind: 'not-a-word' }],
    ['être composé/composée (de qn/qc)', { kind: 'not-a-word' }],
    ['  ', { kind: 'not-a-word' }],
  ])('%s', (text, expected) => {
    expect(cleanFrench(text)).toEqual(expected)
  })

  it('has rules only for languages with a lexicon', () => {
    expect(cleaningRules('fr')).toBe(cleanFrench)
    expect(cleaningRules('es')).toBeUndefined()
    expect(cleaningRules('toString')).toBeUndefined()
  })
})

describe('matching', () => {
  const masculine = makeLexeme({ lemma: 'livre', gender: 'm' })
  const feminine = makeLexeme({ lemma: 'livre', gender: 'f' })
  const verb = makeLexeme({ lemma: 'livre', pos: 'verb' })

  it('ranks candidates that fit the hints first without removing any', () => {
    expect(rankCandidates([masculine, verb, feminine], { pos: 'noun', gender: 'f' }).map((lexeme) => lexeme.id))
      .toEqual(['fr:livre:noun:f', 'fr:livre:noun:m', 'fr:livre:verb'])
    expect(rankCandidates([verb, masculine], {}).map((lexeme) => lexeme.id)).toEqual(['fr:livre:noun:m', 'fr:livre:verb'])
  })

  it('classifies coverage', () => {
    const word = (hints = {}) => ({ kind: 'word' as const, lemma: 'livre', hints })
    expect(classifyCoverage({ kind: 'not-a-word' }, [masculine])).toEqual({ status: 'not-a-word' })
    expect(classifyCoverage(word(), [])).toEqual({ status: 'not-found' })
    expect(classifyCoverage(word({ pos: 'noun', gender: 'f' }), [feminine])).toEqual({ status: 'found' })
    expect(classifyCoverage(word({ pos: 'noun', gender: 'f' }), [masculine, feminine])).toEqual({ status: 'several' })
    expect(classifyCoverage(word({ pos: 'noun' }), [feminine, verb])).toEqual({ status: 'several' })
    expect(classifyCoverage(word({ pos: 'noun' }), [masculine, feminine])).toEqual({ status: 'several' })
    expect(classifyCoverage(word({ pos: 'noun', gender: 'mf' }), [masculine])).toEqual({ status: 'found' })
    expect(classifyCoverage(word({ pos: 'noun', gender: 'f' }), [masculine, verb])).toEqual({ status: 'disagreement', detail: 'note says f., lexicon has noun m.' })
    expect(classifyCoverage(word({ pos: 'adj' }), [masculine, verb])).toEqual({ status: 'disagreement', detail: 'note says adj, lexicon has noun m., verb' })
  })
})
