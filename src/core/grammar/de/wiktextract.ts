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
  return {
    kind: 'kept', unmapped,
    lexeme: {
      id: lexemeId('de', lemma, pos, gender), lemma, pos, ...(gender && { gender }),
      forms,
      tags: [...tags],
    },
  }
}
