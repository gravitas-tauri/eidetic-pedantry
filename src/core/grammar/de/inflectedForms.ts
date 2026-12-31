import type { Lexeme } from '../../lexicon'
import { compound, distinct, persons, question, type InflectedFormResult } from '../inflectedForms'
import { adjectiveForms } from './adjectives'

const cases = [
  ['nom', 'Nominativ', { m: 'der', f: 'die', n: 'das', pl: 'die' }],
  ['acc', 'Akkusativ', { m: 'den', f: 'die', n: 'das', pl: 'die' }],
  ['dat', 'Dativ', { m: 'dem', f: 'der', n: 'dem', pl: 'den' }],
  ['gen', 'Genitiv', { m: 'des', f: 'der', n: 'des', pl: 'der' }],
] as const

function noun(word: Lexeme) {
  const articles: InflectedFormResult[] = []
  const nouns: InflectedFormResult[] = []
  const pluralOnly = word.tags.includes('plural-only')
  for (const [name, label, row] of cases) {
    for (const number of ['sg', 'pl']) {
      if (pluralOnly && number === 'sg') continue
      const slot = name + '.' + number
      const prompt = word.lemma + ' · ' + label + (number === 'sg' ? ' Singular' : ' Plural')
      const gender = number === 'pl' ? 'pl' : word.gender
      const features = 'def.' + slot
      articles.push(gender === 'm' || gender === 'f' || gender === 'n' || gender === 'pl'
        ? question('article', features, prompt + ' · Artikel', [row[gender]])
        : { kind: 'article', features, status: 'unavailable', reason: 'Gender unclear' })
      if (slot === 'nom.sg' || (pluralOnly && slot === 'nom.pl')) continue
      nouns.push(slot === 'nom.pl'
        ? question('plural', 'pl', prompt, word.forms.pl)
        : question('declension', slot, prompt, word.forms[slot]))
    }
  }
  return articles.concat(nouns)
}

function agreement(word: Lexeme) {
  const table = adjectiveForms(word)
  const patterns = { strong: 'stark', weak: 'schwach', mixed: 'gemischt' }
  const columns = { 'm.sg': 'Maskulinum Singular', 'f.sg': 'Femininum Singular', 'n.sg': 'Neutrum Singular', pl: 'Plural' }
  const results: InflectedFormResult[] = []
  for (const [pattern, title] of Object.entries(patterns)) {
    for (const [name, label] of cases) {
      for (const [column, description] of Object.entries(columns)) {
        const key = [pattern, name, column].join('.')
        results.push(question('agreement', key, [word.lemma, title, label + ' ' + description].join(' · '), table[key]))
      }
    }
  }
  return results
}

const subjects = ['ich', 'du', 'er', 'wir', 'ihr', 'sie']
const haben = ['habe', 'hast', 'hat', 'haben', 'habt', 'haben']
const sein = ['bin', 'bist', 'ist', 'sind', 'seid', 'sind']
const hatten = ['hatte', 'hattest', 'hatte', 'hatten', 'hattet', 'hatten']
const waren = ['war', 'warst', 'war', 'waren', 'wart', 'waren']
const werden = ['werde', 'wirst', 'wird', 'werden', 'werdet', 'werden']

const accusative = ['mich', 'dich', 'sich', 'uns', 'euch', 'sich']
const dative = ['mir', 'dir', 'sich', 'uns', 'euch', 'sich']

function reflexivePronouns(tags: string[]) {
  if (!tags.includes('reflexive-only')) return
  const acc = tags.includes('reflexive:acc')
  const dat = tags.includes('reflexive:dat')
  if (acc !== dat) return acc ? accusative : dative
}

const reflexiveWords = new Set([...accusative, ...dative])

function simpleForms(values: string[], pronoun: string) {
  // A subject-first prompt cannot take subordinate order such as "mich spute".
  const variants = distinct(values).filter(value => !reflexiveWords.has(value.split(' ')[0]!))
  // Separable verbs can also include the joined subordinate-clause spelling.
  const split = variants.filter(value => value.includes(' '))
  return (split.length ? split : variants).map(value => {
    const [finite, ...rest] = value.split(' ')
    if (rest[0] === pronoun) return value
    return [finite, pronoun, ...rest].join(' ')
  })
}

export function inflectedForms(word: Lexeme): InflectedFormResult[] {
  if (word.pos === 'noun') return noun(word)
  if (word.pos === 'adj') return agreement(word)
  const reflexive = word.tags.includes('reflexive-only') ||
    (word.tags.includes('reflexive') && !word.tags.includes('plain-use'))
  const pronouns = reflexivePronouns(word.tags)
  const lemma = reflexive ? 'sich ' + word.lemma : word.lemma
  const recorded = word.forms['ptcp.past']
  const participles = pronouns ? recorded?.map(value => value.replace(/^sich(?:\s+|$)/, '')) : recorded
  const auxiliaries = new Set(word.tags.filter(tag => tag.startsWith('aux:')))
  const table = auxiliaries.size !== 1 ? undefined
    : auxiliaries.has('aux:haben') ? haben : auxiliaries.has('aux:sein') ? sein : undefined
  const pastTable = auxiliaries.size !== 1 ? undefined
    : auxiliaries.has('aux:haben') ? hatten : auxiliaries.has('aux:sein') ? waren : undefined

  return ['pres', 'pret', 'perf', 'plup', 'fut1'].flatMap(tense => persons.map((person, i): InflectedFormResult => {
    const features = 'ind.' + tense + '.' + person
    if (reflexive && !pronouns) return { kind: 'conjugation', features, status: 'unavailable', reason: 'Reflexive use unclear' }
    const impersonal = (tense === 'pres' && word.tags.includes('impersonal:pres')) ||
      (tense === 'pret' && word.tags.includes('impersonal:pret'))
    const subject = impersonal && i === 2 ? 'es' : subjects[i]!
    const pronoun = pronouns?.[i]
    if (tense === 'perf' || tense === 'plup') {
      const auxiliary = (tense === 'perf' ? table : pastTable)?.[i]
      const prefix = auxiliary && pronoun ? auxiliary + ' ' + pronoun : auxiliary
      return compound(participles, features, lemma + (tense === 'perf' ? ' · Perfekt' : ' · Plusquamperfekt'), subject, prefix)
    }
    if (tense === 'fut1') {
      const prefix = [werden[i], pronoun].filter(Boolean).join(' ')
      return question('conjugation', features, lemma + ' · Futur I', word.lemma.trim() ? [prefix + ' ' + word.lemma] : [], subject)
    }
    const label = tense === 'pres' ? 'Präsens' : 'Präteritum'
    const recorded = word.forms[features] ?? []
    const values = pronoun ? simpleForms(recorded, pronoun)
      : impersonal && i === 2 ? recorded.map(value => value.replace(/^es\s+/iu, '')) : recorded
    return question('conjugation', features, lemma + ' · ' + label, values, subject)
  }))
}

export function definiteArticle(word: Lexeme, plural: boolean, grammaticalCase = 'nom') {
  const row = cases.find(([key]) => key === grammaticalCase)?.[2]
  if (plural) return row?.pl
  const gender = word.gender
  return gender === 'm' || gender === 'f' || gender === 'n' ? row?.[gender] : undefined
}

export function cues(features: string, word: Lexeme | undefined, _answers: string[], storedPrompt: string) {
  if (features === 'def.nom.sg' || features === 'pl') return { lines: [] }
  const [first, second, ...rest] = features.split('.')
  const grammaticalCase = cases.find(([key]) => key === first)?.[1]
  if (grammaticalCase && !rest.length && (second === 'sg' || second === 'pl')) {
    return { lines: [grammaticalCase, second === 'sg' ? 'Singular' : 'Plural'] }
  }
  if (first === 'ind') {
    const tense = new Map(Object.entries({ pres: 'Präsens', pret: 'Präteritum', perf: 'Perfekt', plup: 'Plusquamperfekt', fut1: 'Futur I' })).get(second!)
    const index = persons.findIndex(key => key === rest.join('.'))
    if (!tense || index < 0) return
    const impersonal = index === 2 && (second === 'pres' || second === 'pret') &&
      (word?.forms[features]?.length ? word.tags.includes('impersonal:' + second) : / · es(?: ___)?$/.test(storedPrompt))
    const subject = impersonal ? 'es' : subjects[index]!
    const reflexive = word && (word.tags.includes('reflexive-only') || (word.tags.includes('reflexive') && !word.tags.includes('plain-use')))
    const lemma = reflexive ? 'sich ' + word.lemma : word?.lemma
    return { lines: [tense, subject], subject, lemma }
  }
  const strength = new Map(Object.entries({ weak: 'Schwach', strong: 'Stark', mixed: 'Gemischt' })).get(first!)
  const label = cases.find(([key]) => key === second)?.[1]
  const column = new Map(Object.entries({ 'm.sg': ['Maskulinum', 'Singular'], 'f.sg': ['Femininum', 'Singular'],
    'n.sg': ['Neutrum', 'Singular'], pl: ['Plural'] })).get(rest.join('.'))
  if (strength && label && column) return { lines: [strength, label, ...column] }
}
