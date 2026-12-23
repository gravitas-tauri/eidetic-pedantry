// Import directly because the lexicon index re-exports this grammar pack.
// noinspection ES6PreferShortImport
import { lexemeId, type PartOfSpeech } from '../../lexicon/lexeme'
import type { Conversion } from '../LanguagePack'
import { headword, objects, strings } from './headword'

const genders = { masculine: 'm', feminine: 'f', neuter: 'n' } as const
const cases = { nominative: 'nom', accusative: 'acc', dative: 'dat', genitive: 'gen' }
const persons = { 'first-person': '1', 'second-person': '2', 'third-person': '3' }

// Table metadata, spelling variants and compound constructions are not missing inflections.
const ignoredTags = new Set([
  'table-tags', 'inflection-template', 'class', 'canonical', 'romanization', 'alternative', 'multiword-construction',
])

function feature(tags: Set<string>, options: Record<string, string>) {
  return Object.entries(options).find(([tag]) => tags.has(tag))?.[1]
}

function verbKey(tags: Set<string>, number?: string) {
  if (tags.has('multiword-construction')) return
  if (tags.has('participle')) return tags.has('past') ? 'ptcp.past' : tags.has('present') ? 'ptcp.pres' : undefined
  if (tags.has('infinitive')) return tags.has('infinitive-zu') ? 'inf.zu' : 'inf'
  const person = feature(tags, persons)
  if (!person || !number) return
  const mood = feature(tags, { 'subjunctive-ii': 'subj.ii', 'subjunctive-i': 'subj.i', imperative: 'imp.pres', preterite: 'ind.pret', present: 'ind.pres' })
  if (mood) return [mood, person, number].join('.')
}

function formKey(pos: PartOfSpeech, tags: Set<string>) {
  const number = feature(tags, { singular: 'sg', plural: 'pl' })
  if (pos === 'verb') return verbKey(tags, number)
  const grammaticalCase = feature(tags, cases)
  if (pos === 'noun') {
    if (number === 'pl' && (!grammaticalCase || grammaticalCase === 'nom')) return 'pl'
    if (grammaticalCase) return grammaticalCase + '.' + (number ?? 'sg')
    return
  }
  const degree = feature(tags, { comparative: 'comp', superlative: 'sup' })
  if (!grammaticalCase) return tags.size === 1 ? degree : undefined
  const declension = feature(tags, { strong: 'strong', weak: 'weak', mixed: 'mixed' })
  const gender = feature(tags, genders)
  if (!declension || !number || (!gender && number === 'sg')) return
  return [degree, declension, grammaticalCase, gender, number].filter(Boolean).join('.')
}

// Only first and second person singular distinguish the pronoun cases.
function pronounCase(person: string, pronoun: string | undefined) {
  if (pronoun === (person === '1' ? 'mich' : 'dich')) return 'reflexive:acc'
  if (pronoun === (person === '1' ? 'mir' : 'dir')) return 'reflexive:dat'
}

// Match the actual finite verb so another clause cannot supply the evidence.
function exampleCase(text: string, forms: Record<string, string[]>) {
  const match = /^(ich|du) (\p{L}+) (mich|mir|dich|dir)\b/iu.exec(text)
  if (!match) return
  const [, subject, finite, pronoun] = match.map(value => value.toLowerCase())
  const person = subject === 'ich' ? '1' : '2'
  if (!['pres', 'pret'].some(tense => forms['ind.' + tense + '.' + person + '.sg']
    ?.some(form => form.split(' ')[0] === finite))) return
  return pronounCase(person, pronoun)
}

function reflexiveTags(senses: Record<string, unknown>[], forms: Record<string, string[]>) {
  const labels = senses.map(sense => strings(sense.tags))
  if (labels.some(tags => !tags.includes('reflexive') || tags.includes('transitive') || tags.includes('intransitive'))) {
    return ['plain-use']
  }
  const tags = ['reflexive-only']
  for (const person of ['1', '2']) {
    for (const tense of ['pres', 'pret']) {
      for (const value of forms['ind.' + tense + '.' + person + '.sg'] ?? []) {
        const evidence = pronounCase(person, value.split(' ')[1])
        if (evidence) tags.push(evidence)
      }
    }
  }
  for (const sense of senses) {
    const traits = strings(sense.tags)
    if (traits.includes('impersonal')) continue
    if (traits.includes('accusative')) tags.push('reflexive:acc')
    if (traits.includes('dative')) tags.push('reflexive:dat')
    for (const example of objects(sense.examples)) {
      if (typeof example.text !== 'string') continue
      const evidence = exampleCase(example.text, forms)
      if (evidence) tags.push(evidence)
    }
  }
  return tags
}

export function fromWiktextract(input: unknown): Conversion {
  const entry = headword(input)
  if (entry.kind !== 'headword') return entry
  const { record, word: lemma, partOfSpeech: pos, senses } = entry
  const traits = new Set(senses.flatMap(sense => strings(sense.tags)))
  let gender: typeof genders[keyof typeof genders] | undefined
  if (pos === 'noun') {
    const found = Object.entries(genders).filter(([tag]) => traits.has(tag))
    if (found.length !== 1) return { kind: 'skipped', reason: 'missing-noun-class' }
    gender = found[0]![1]
  }
  const tags = new Set(['strong', 'weak', 'mixed', 'irregular', 'reflexive', 'plural-only'].filter(tag => traits.has(tag)))
  const forms: Record<string, string[]> = {}
  const unmapped: string[] = []
  for (const item of objects(record.forms)) {
    const form = item.form
    if (typeof form !== 'string' || !/\p{L}/u.test(form)) continue
    const features = new Set(strings(item.tags))
    // The lexeme format cannot retain usage qualifiers on individual forms.
    if (features.has('nonstandard') || features.has('obsolete') || features.has('archaic')) continue
    if (pos === 'verb' && features.has('auxiliary')) {
      for (const aux of ['sein', 'haben']) if (form.split(' or ').includes(aux)) tags.add('aux:' + aux)
      continue
    }
    const key = formKey(pos, features)
    if (!key) {
      const labels = [...features]
      if (!labels.some(tag => ignoredTags.has(tag))) {
        unmapped.push(`${pos}: ${labels.sort().join(' ') || '(untagged)'}`)
      }
      continue
    }
    const variants = (forms[key] ??= [])
    if (!variants.includes(form)) variants.push(form)
  }
  if (pos === 'verb' && tags.has('reflexive')) {
    for (const tag of reflexiveTags(senses, forms)) tags.add(tag)
  }
  return {
    kind: 'kept', unmapped,
    lexeme: {
      id: lexemeId('de', lemma, pos, gender), lemma, pos, ...(gender && { gender }),
      forms,
      tags: [...tags],
    },
  }
}
