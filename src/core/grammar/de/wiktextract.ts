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
  'diminutive', 'diminutive-form', 'counterpart', 'noun-counterpart', 'compound', 'compound-construction',
])

function templateText(record: Record<string, unknown>) {
  return [
    ...objects(record.head_templates),
    ...objects(record.inflection_templates),
  ].flatMap(template => [
    typeof template.expansion === 'string' ? template.expansion : '',
    ...Object.values(template.args && typeof template.args === 'object' && !Array.isArray(template.args)
      ? template.args as Record<string, unknown>
      : {}).filter((value): value is string => typeof value === 'string'),
  ])
}

function principalParts(record: Record<string, unknown>) {
  const sources = [...new Set(templateText(record).filter(text => text.length))]
  const agreed = (pattern: RegExp) => {
    const matches = sources.map(text => [...text.matchAll(pattern)].map(match => match[1]!.trim())
      .flatMap(value => value.split(/\s+or\s+/iu).map(alternative => alternative.trim())))
      .filter(values => values.length)
    if (!matches.length) return
    const reference = matches[0]!.join('\n')
    if (matches.some(values => values.join('\n') !== reference)) return
    if (matches[0]!.some(value => !value || /\s/.test(value))) return
    return matches[0]
  }
  const past = agreed(/(?:past tense|preterite|präteritum)\s*:?\s*([^,;.]+)/giu)
  const participle = agreed(/past participle\s*:?\s*([^,;.]+)/giu)
  return { past, participle }
}

function adjectiveKnownForms(record: Record<string, unknown>, lemma: string) {
  const known = new Set([lemma])
  const sourceForms: Record<string, string[]> = {}
  for (const item of objects(record.forms)) {
    const form = item.form
    const features = new Set(strings(item.tags))
    if (typeof form !== 'string') continue
    if (!features.has('predicative') && (features.has('comparative') || features.has('superlative'))) known.add(form)
    const key = formKey('adj', features, form)
    if (key) (sourceForms[key] ??= []).push(form)
  }
  for (const prefix of ['', 'comp.', 'sup.']) {
    const nominatives = sourceForms[prefix + 'strong.nom.f.sg']
    if (!nominatives?.length) continue
    const stems = nominatives.map(form => form.endsWith('e') ? form.slice(0, -1) : '')
    if (stems.some(stem => !stem)) continue
    const declensions = ['strong', 'weak', 'mixed']
    const cases = ['nom', 'acc', 'dat', 'gen']
    const columns = ['m.sg', 'f.sg', 'n.sg', 'pl']
    const complete = declensions.every(declension => cases.every(name => columns.every(column =>
      sourceForms[prefix + [declension, name, column].join('.')]?.length)))
    if (complete) for (const stem of stems) known.add(stem)
  }
  return known
}

function feature(tags: Set<string>, options: Record<string, string>) {
  return Object.entries(options).find(([tag]) => tags.has(tag))?.[1]
}

function verbKey(tags: Set<string>, number?: string, form?: string) {
  if (tags.has('multiword-construction')) return
  if (tags.has('participle')) return tags.has('past') ? 'ptcp.past' : tags.has('present') ? 'ptcp.pres' : undefined
  if (tags.has('infinitive')) return tags.has('infinitive-zu') ? 'inf.zu' : 'inf'
  if (tags.has('impersonal') && form && /^es\s+/iu.test(form)) {
    if (tags.has('present')) return 'ind.pres.3.sg'
    if (tags.has('preterite') || tags.has('past')) return 'ind.pret.3.sg'
  }
  const person = feature(tags, persons)
  if (!person || !number) return
  const mood = feature(tags, { 'subjunctive-ii': 'subj.ii', 'subjunctive-i': 'subj.i', imperative: 'imp.pres', preterite: 'ind.pret', past: 'ind.pret', present: 'ind.pres' })
  if (mood) return [mood, person, number].join('.')
}

function formKey(pos: PartOfSpeech, tags: Set<string>, form?: string) {
  const number = feature(tags, { singular: 'sg', plural: 'pl' })
  if (pos === 'verb') return verbKey(tags, number, form)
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

export function fromWiktextract(input: unknown, mode?: 'noun-candidate'): Conversion {
  const entry = headword(input, mode)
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
  if (pos === 'verb' && templateText(record).some(text => {
    const split = /^([\p{L}]+)\.([\p{L}]+)(?:<|$)/u.exec(text)
    return split && split[1]! + split[2]! === lemma
  })) tags.add('separable')
  const forms: Record<string, string[]> = {}
  const unmapped: string[] = []
  const principal: { past?: string[]; participle?: string[] } = pos === 'verb' ? principalParts(record) : {}
  const knownAdjectiveForms = pos === 'adj' ? adjectiveKnownForms(record, lemma) : undefined
  const unresolvedProscribed: { form: string; features: Set<string> }[] = []
  for (const item of objects(record.forms)) {
    const form = item.form
    if (typeof form !== 'string' || !/\p{L}/u.test(form)) continue
    const features = new Set(strings(item.tags))
    // The lexeme format cannot retain usage qualifiers on individual forms.
    if (features.has('nonstandard') || features.has('obsolete') || features.has('archaic')) continue
    if (features.has('proscribed')) {
      const proscribedKey = pos === 'verb' ? verbKey(features, feature(features, { singular: 'sg', plural: 'pl' }), form) : formKey(pos, features, form)
      if (proscribedKey) tags.add(`proscribed:${proscribedKey}:${form}`)
      else unresolvedProscribed.push({ form, features })
      unmapped.push(`proscribed conflict: ${pos}: ${form}`)
      continue
    }
    if (pos === 'adj' && features.has('predicative')) {
      if (knownAdjectiveForms?.has(form)) continue
      const labels = [...features]
      unmapped.push(`adj: ${labels.sort().join(' ')}`)
      continue
    }
    if (pos === 'verb' && features.has('auxiliary')) {
      for (const aux of ['sein', 'haben']) if (form.split(' or ').includes(aux)) tags.add('aux:' + aux)
      continue
    }
    if (pos === 'verb' && principal.past?.includes(form) && features.has('past') &&
        !features.has('plural') && !feature(features, persons)) {
      continue
    }
    if (pos === 'verb' && features.has('past') && !feature(features, persons) &&
        !features.has('participle') && !features.has('preterite') && !principal.past) {
      const labels = [...features]
      if (!labels.some(tag => ignoredTags.has(tag))) unmapped.push(`${pos}: ${labels.sort().join(' ') || '(untagged)'}`)
      continue
    }
    // Bare gender labels describe noun relationships, reported separately by the publisher.
    if (pos === 'noun' && features.size === 1 && (features.has('feminine') || features.has('masculine'))) continue
    const key = formKey(pos, features, form)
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
  if (pos === 'verb') {
    for (const banned of unresolvedProscribed) {
      if ((banned.features.has('past') || banned.features.has('preterite')) && !banned.features.has('participle')) {
        // Preserve the ban for preterite forms supplied by other records.
        const specifiedNumber = feature(banned.features, { singular: 'sg', plural: 'pl' })
        for (const number of specifiedNumber ? [specifiedNumber] : ['sg', 'pl']) {
          for (const person of ['1', '2', '3']) tags.add(`proscribed:ind.pret.${person}.${number}:${banned.form}`)
        }
      }
      for (const [key, variants] of Object.entries(forms)) {
        const number = feature(banned.features, { singular: 'sg', plural: 'pl' })
        if (key.startsWith('ind.pret.') && (!number || key.endsWith('.' + number)) && variants.includes(banned.form)) {
          tags.add(`proscribed:${key}:${banned.form}`)
        }
      }
      if (!banned.features.has('plural') && principal.past?.includes(banned.form)) {
        tags.add(`proscribed:ind.pret.1.sg:${banned.form}`)
        tags.add(`proscribed:ind.pret.3.sg:${banned.form}`)
      }
    }
    const recordedPreterites = ['ind.pret.1.sg', 'ind.pret.3.sg'].flatMap(key => forms[key] ?? [])
    const pastConflict = recordedPreterites.some(form => !principal.past?.includes(form))
    if (principal.past && !pastConflict) {
      for (const key of ['ind.pret.1.sg', 'ind.pret.3.sg']) {
        if (!forms[key]?.length) forms[key] = [...principal.past]
      }
    }
    if (principal.participle && !forms['ptcp.past']?.length) {
      forms['ptcp.past'] = [...principal.participle]
    }
  }
  for (const [key, variants] of Object.entries(forms)) {
    if (!variants.some(form => /^es\s+/iu.test(form))) continue
    if (key === 'ind.pres.3.sg') tags.add('impersonal:pres')
    if (key === 'ind.pret.3.sg') tags.add('impersonal:pret')
  }
  for (const tag of tags) {
    if (!tag.startsWith('proscribed:')) continue
    const separator = tag.indexOf(':', 'proscribed:'.length)
    if (separator < 0) continue
    const key = tag.slice('proscribed:'.length, separator)
    const form = tag.slice(separator + 1)
    if (forms[key]) forms[key] = forms[key]!.filter(value => value !== form)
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
