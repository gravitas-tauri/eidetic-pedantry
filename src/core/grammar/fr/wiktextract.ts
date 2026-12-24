// Import directly because the lexicon index re-exports this grammar pack.
// noinspection ES6PreferShortImport
import { lexemeId, type PartOfSpeech } from '../../lexicon/lexeme'
import type { Conversion } from '../LanguagePack'

type Gender = 'm' | 'f' | 'mf'

const partsOfSpeech: Record<string, PartOfSpeech> = { noun: 'noun', verb: 'verb', adj: 'adj' }

type Json = Record<string, unknown>
const isObject = (value: unknown): value is Json => typeof value === 'object' && value !== null && !Array.isArray(value)
const objects = (value: unknown): Json[] => (Array.isArray(value) ? value.filter(isObject) : [])
const strings = (value: unknown): string[] => (Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : [])

// A spelling in one cell can supply the missing IPA annotation for another.
// Keep this evidence local to one verb, even when several records share an ID.
function conjugationPronunciations(forms: Json[]): Set<Json> {
  const pronunciations = new Map<string, Set<string>>()
  const groups = new Map<string, Json[]>()
  for (const entry of forms) {
    const { form, ipa } = entry
    if (typeof form !== 'string' || !form.trim()) continue
    if (typeof ipa === 'string' && ipa.trim()) {
      const values = pronunciations.get(form) ?? new Set<string>()
      values.add(ipa.trim().replace(/^\/(.+)\/$/, '$1'))
      pronunciations.set(form, values)
    }
    if (entry.source !== 'conjugation') continue
    const key = strings(entry.tags).sort().join(' ')
    const group = groups.get(key) ?? []
    group.push(entry)
    groups.set(key, group)
  }

  const excluded = new Set<Json>()
  for (const group of groups.values()) {
    if (group.length < 2) continue
    const evidence = new Set<string>()
    let hasSpelling = false
    for (const { form } of group) {
      if (typeof form !== 'string' || /^\/.+\/$/.test(form)) continue
      hasSpelling = true
      for (const value of pronunciations.get(form) ?? []) evidence.add(value)
    }
    if (!hasSpelling) continue
    for (const entry of group) {
      const text = entry.form
      // A spelling can coincide with its own pronunciation, as in va /va/.
      if (typeof text !== 'string' || pronunciations.has(text)) continue
      if (/^\/.+\/$/.test(text) || evidence.has(text)) excluded.add(entry)
    }
  }
  return excluded
}

/**
 * Turn one record of the English-Wiktionary Wiktextract extract into a lexeme
 * for `language`, or say why it is left out. Only grammar is kept: no
 * meanings, pronunciation or etymology.
 *
 * `unmapped` lists the sorted tags of inflected forms whose features have no
 * feature key, so the lexicon update can report them instead of silently
 * losing them.
 */
export function fromWiktextract(record: unknown, language: string): Conversion {
  if (!isObject(record)) return { kind: 'bad', reason: 'not an object' }
  if ('redirect' in record && !('word' in record)) return { kind: 'skipped', reason: 'not-an-entry' }
  if (record.lang_code !== language) return { kind: 'skipped', reason: 'other-language' }
  const { word, pos } = record
  if (typeof word !== 'string' || !word.trim()) return { kind: 'bad', reason: 'no word' }
  if (typeof pos !== 'string') return { kind: 'bad', reason: 'no part of speech' }
  const partOfSpeech = partsOfSpeech[pos]
  if (!partOfSpeech) return { kind: 'skipped', reason: 'other-part-of-speech' }
  const senses = objects(record.senses)
  if (senses.length && senses.every((sense) => 'form_of' in sense || strings(sense.tags).includes('form-of'))) {
    return { kind: 'skipped', reason: 'inflected-form' }
  }
  // A past participle listed as a verb headword (*dit*, *accusé*) belongs to its verb (*dire*, *accuser*).
  if (objects(record.head_templates).some((head) => typeof head.name === 'string' && head.name.endsWith('past participle'))) {
    return { kind: 'skipped', reason: 'inflected-form' }
  }
  if (/\s/.test(word)) return { kind: 'skipped', reason: 'multi-word' }

  const forms = objects(record.forms)
  const senseTags = new Set(senses.flatMap((sense) => strings(sense.tags)))
  const tags: string[] = []
  const unmapped: string[] = []
  const result: Record<string, string[]> = {}
  const reflexiveForms: Record<string, string[]> = {}
  const add = (key: string, form: string) => {
    const values = (result[key] ??= [])
    if (!values.includes(form)) values.push(form)
  }

  let reflexiveInfinitive = false
  let plainInfinitive = false
  let gender: Gender | undefined
  if (partOfSpeech === 'noun') {
    const found = nounGender(record, senseTags)
    if (!found) return { kind: 'skipped', reason: 'missing-noun-class' }
    gender = found.gender
    if (found.pluralOnly) tags.push('plural-only')
    for (const form of forms) {
      const text = form.form
      const formTags = strings(form.tags)
      if (typeof text === 'string' && formTags.length === 1 && formTags[0] === 'plural') add('pl', text)
    }
    if (!result.pl && !found.pluralOnly && isInvariable(record, senseTags)) add('pl', word)
  } else {
    const excluded = partOfSpeech === 'verb' ? conjugationPronunciations(forms) : undefined
    for (const form of forms) {
      if (excluded?.has(form)) continue
      const text = form.form
      if (typeof text !== 'string' || !text.trim()) continue
      const formTags = strings(form.tags)
      if (partOfSpeech === 'verb') {
        // Wiktextract sometimes puts a transcription in form itself.
        // A separate ipa field can accompany a valid spelling.
        if (/^\/.+\/$|[ɑɔəɛɡɥʁʃʒ]/u.test(text)) continue
        if (formTags.includes('infinitive') && !formTags.includes('multiword-construction')) {
          if (/^(se |s['’])/.test(text)) reflexiveInfinitive = true
          else if (text === word) plainInfinitive = true
        }
        const auxiliary = /^(?:s['’])?(avoir|être) \+ /.exec(text)
        if (auxiliary && formTags.includes('infinitive')) tags.push(`aux:${auxiliary[1] === 'être' ? 'etre' : 'avoir'}`)
        const plain = formTags.filter((tag) => tag !== 'reflexive')
        if (ignoredVerbForm(plain)) continue
        const key = verbFeatureKey(plain)
        if (!key) unmapped.push(`verb: ${[...formTags].sort().join(' ')}`)
        // Elided forms such as m'abonne can lack the reflexive tag.
        else if (plain.length === formTags.length && !/^(?:me |te |se |nous |vous |[mts]['’])/.test(text)) add(key, text)
        else (reflexiveForms[key] ??= []).push(text)
      } else {
        if (ignoredAdjectiveForm(formTags)) continue
        const key = adjectiveFeatureKey(formTags)
        if (key) add(key, text)
        else unmapped.push(`adj: ${[...formTags].sort().join(' ')}`)
      }
    }
    if (partOfSpeech === 'verb') {
      if (reflexiveInfinitive) {
        const plainPresent = Object.keys(result).some(key => key.startsWith('ind.pres.'))
        if (!plainInfinitive && !plainPresent) tags.unshift('reflexive', 'reflexive-only')
        else tags.push('reflexive')
      }
      // Many verbs add a reflexive table (*se chercher*) to the plain one; keep
      // its forms only where the plain table has none, as for *se fier*.
      for (const [key, values] of Object.entries(reflexiveForms)) {
        tags.push('reflexive')
        if (!result[key]) for (const value of values) add(key, value)
      }
      if (senseTags.has('reflexive') || senseTags.has('pronominal')) tags.push('reflexive')
      if (categoryNames(record).some((name) => /irregular verbs$/i.test(name))) tags.push('irregular')
    }
  }

  return {
    kind: 'kept',
    lexeme: { id: lexemeId(language, word, partOfSpeech, gender), lemma: word, pos: partOfSpeech, ...(gender && { gender }), forms: result, tags: [...new Set(tags)] },
    unmapped,
  }
}

function nounGender(record: Json, senseTags: ReadonlySet<string>): { gender: Gender; pluralOnly: boolean } | null {
  const template = objects(record.head_templates).find((head) => typeof head.name === 'string' && head.name.endsWith('-noun'))
  const args = template && isObject(template.args) ? template.args : {}
  const codes = [args['1'], args.g, args.g2].filter((code): code is string => typeof code === 'string')
  let masculine = false
  let feminine = false
  let pluralOnly = false
  for (const code of codes) {
    const [genders = '', number] = code.split('-')
    if (number === 'p') pluralOnly = true
    if (genders.startsWith('mf')) masculine = feminine = true
    else if (genders === 'm') masculine = true
    else if (genders === 'f') feminine = true
  }
  if (!masculine && !feminine) {
    masculine = senseTags.has('masculine')
    feminine = senseTags.has('feminine')
  }
  if (masculine && feminine) return { gender: 'mf', pluralOnly }
  if (masculine) return { gender: 'm', pluralOnly }
  if (feminine) return { gender: 'f', pluralOnly }
  return null
}

function isInvariable(record: Json, senseTags: ReadonlySet<string>): boolean {
  return senseTags.has('invariable') || objects(record.head_templates).some((head) => typeof head.expansion === 'string' && head.expansion.includes('(invariable)'))
}

function categoryNames(record: Json): string[] {
  const categories = Array.isArray(record.categories) ? record.categories : []
  return categories.flatMap((category) => (typeof category === 'string' ? [category] : isObject(category) && typeof category.name === 'string' ? [category.name] : []))
}

/** Table metadata, the headword, compound tenses, transliterations and alternative spellings. */
const ignoredFormTags = ['table-tags', 'inflection-template', 'canonical', 'multiword-construction', 'romanization', 'alternative']

/** Table metadata, compound tenses (built from the auxiliary) and the infinitive (the lemma itself). */
function ignoredVerbForm(tags: readonly string[]): boolean {
  return tags.some((tag) => ignoredFormTags.includes(tag)) || (tags.length === 1 && tags[0] === 'infinitive')
}

/** Table metadata, and the masculine singular (the lemma itself). */
function ignoredAdjectiveForm(tags: readonly string[]): boolean {
  const lemmaForm = tags.every((tag) => tag === 'masculine' || tag === 'singular') && tags.includes('masculine')
  return lemmaForm || tags.some((tag) => ignoredFormTags.includes(tag))
}

const moods: Record<string, string> = { indicative: 'ind', subjunctive: 'sub', conditional: 'cond', imperative: 'imp' }
const persons: Record<string, string> = { 'first-person': '1', 'second-person': '2', 'third-person': '3' }
const numbers: Record<string, string> = { singular: 'sg', plural: 'pl' }

/**
 * Feature key for a simple-tense verb form, such as `ind.pres.1.pl`, or a
 * participle, `ptcp.pres` or `ptcp.past`. Returns null for any tag it does
 * not recognise.
 */
export function verbFeatureKey(tags: readonly string[]): string | null {
  const set = new Set(tags)
  if (set.has('participle')) {
    set.delete('participle')
    set.delete('gerund')
    if (set.size === 1 && set.has('past')) return 'ptcp.past'
    if (set.size === 1 && set.has('present')) return 'ptcp.pres'
    return null
  }
  const mood = take(set, moods)
  const person = take(set, persons)
  const number = take(set, numbers)
  if (!mood || !person || !number) return null
  let tense: string | null
  if (set.has('historic') && set.has('past')) { set.delete('historic'); set.delete('past'); tense = 'phist' }
  else if (set.delete('present')) tense = 'pres'
  else if (set.delete('imperfect')) tense = 'impf'
  else if (set.delete('future')) tense = 'fut'
  else tense = mood === 'cond' || mood === 'imp' ? 'pres' : null
  if (!tense || set.size) return null
  return `${mood}.${tense}.${person}.${number}`
}

/**
 * Feature key for an adjective form: `f.sg`, `m.pl`, `f.pl`, `pl`,
 * `m.sg.vowel`, or `comp` and `sup` for an irregular comparative or
 * superlative (*meilleur*, *le meilleur*).
 */
export function adjectiveFeatureKey(tags: readonly string[]): string | null {
  if (tags.length === 1 && tags[0] === 'comparative') return 'comp'
  if (tags.length === 1 && tags[0] === 'superlative') return 'sup'
  const set = new Set(tags)
  const vowel = set.delete('before-vowel')
  const gender = set.delete('masculine') ? 'm' : set.delete('feminine') ? 'f' : ''
  const number = set.delete('plural') ? 'pl' : 'sg'
  if (number === 'sg') set.delete('singular')
  if (set.size) return null
  if (vowel) return gender === 'm' && number === 'sg' ? 'm.sg.vowel' : null
  if (!gender) return number === 'pl' ? 'pl' : null
  return gender === 'm' && number === 'sg' ? null : `${gender}.${number}`
}

function take(set: Set<string>, table: Record<string, string>): string | null {
  const found = [...set].filter((tag) => tag in table)
  if (found.length !== 1) return null
  set.delete(found[0]!)
  return table[found[0]!]!
}
