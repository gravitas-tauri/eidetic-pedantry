import type { Lexeme } from '../../lexicon'
import { compound, persons, question, type InflectedFormResult } from '../inflectedForms'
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

export function inflectedForms(word: Lexeme): InflectedFormResult[] {
  if (word.pos === 'noun') return noun(word)
  if (word.pos === 'adj') return agreement(word)
  const results: InflectedFormResult[] = []
  for (const [tense, label] of Object.entries({ pres: 'Präsens', pret: 'Präteritum' })) {
    persons.forEach((person, i) => {
      const key = 'ind.' + tense + '.' + person
      results.push(question('conjugation', key, word.lemma + ' · ' + label, word.forms[key], subjects[i]))
    })
  }
  const auxiliaries = new Set(word.tags.filter(tag => tag.startsWith('aux:')))
  const table = auxiliaries.size !== 1 ? undefined
    : auxiliaries.has('aux:haben') ? haben : auxiliaries.has('aux:sein') ? sein : undefined
  return results.concat(persons.map((person, i) => compound(word, 'ind.perf.' + person,
    word.lemma + ' · Perfekt', subjects[i]!, table?.[i])))
}
