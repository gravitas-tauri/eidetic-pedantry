// The grammar index loads the language packs, which import lexemeId from here.
// noinspection ES6PreferShortImport
import { nounFeatureKeys, type NounFeatures } from '../grammar/LanguagePack'

/** Parts of speech kept in the lexicon. Other parts of speech are plain vocabulary with no forms. */
export type PartOfSpeech = 'noun' | 'verb' | 'adj'

/**
 * A word as an abstract unit: lemma, part of speech and optional language-specific attributes.
 * It carries grammar only, never meanings.
 *
 * `forms` maps a feature key (see `featureKey` in `wiktextract.ts`) to every
 * inflected form with that feature, so a feature may have several forms
 * (*travaux* and *travails*). `tags` holds flags such as `reflexive`,
 * `aux:avoir`, `irregular` and `plural-only`.
 */
export interface Lexeme extends NounFeatures {
  id: string
  lemma: string
  pos: PartOfSpeech
  forms: Record<string, string[]>
  tags: string[]
  counterparts?: string[]
}

/**
 * Stable lexeme ID such as `fr:livre:noun:f` or `fr:produire:verb`. It depends
 * only on these values, so a lexeme keeps its ID across lexicon updates.
 */
export function lexemeId(language: string, lemma: string, pos: PartOfSpeech, qualifier?: string): string {
  return [language, lemma, pos, ...(qualifier ? [qualifier] : [])].join(':')
}

/** A copy with sorted feature keys and tags, so serialisation is deterministic. */
export function canonicalLexeme(lexeme: Lexeme): Lexeme {
  const { id, lemma, pos, forms: source, tags } = lexeme
  const features: NounFeatures = {}
  for (const key of nounFeatureKeys) if (lexeme[key] !== undefined) features[key] = lexeme[key]
  const forms: Record<string, string[]> = {}
  for (const key of Object.keys(source).sort()) forms[key] = [...source[key]!]
  const cleanTags = [...tags]
  for (const tag of tags) {
    if (!tag.startsWith('proscribed:')) continue
    const separator = tag.indexOf(':', 'proscribed:'.length)
    if (separator < 0) continue
    const key = tag.slice('proscribed:'.length, separator)
    const form = tag.slice(separator + 1)
    if (forms[key]) forms[key] = forms[key]!.filter(value => value !== form)
  }
  return {
    id, lemma, pos, ...features,
    forms,
    ...(lexeme.counterparts?.length && { counterparts: [...new Set(lexeme.counterparts)].sort() }),
    tags: cleanTags.filter(tag => !tag.startsWith('proscribed:')).sort(),
  }
}

/** Combine two entries with the same ID: every form and tag from both, first-seen order. */
export function mergeLexemes(a: Lexeme, b: Lexeme): Lexeme {
  if (a.id !== b.id) throw new Error(`Cannot merge ${a.id} with ${b.id}`)
  const forms: Record<string, string[]> = {}
  for (const source of [a.forms, b.forms]) {
    for (const [key, values] of Object.entries(source)) {
      const target = (forms[key] ??= [])
      for (const value of values) if (!target.includes(value)) target.push(value)
    }
  }
  const tags = new Set([...a.tags, ...b.tags])
  for (const tag of tags) {
    if (!tag.startsWith('proscribed:')) continue
    const separator = tag.indexOf(':', 'proscribed:'.length)
    if (separator < 0) continue
    const key = tag.slice('proscribed:'.length, separator)
    const form = tag.slice(separator + 1)
    const values = forms[key]
    if (values) forms[key] = values.filter(value => value !== form)
  }
  // Exclusive use must hold for every entry sharing the lexeme ID.
  if (tags.has('reflexive-only') && !(a.tags.includes('reflexive-only') && b.tags.includes('reflexive-only'))) {
    tags.delete('reflexive-only')
    tags.delete('reflexive:acc')
    tags.delete('reflexive:dat')
    tags.add('plain-use')
  }
  const counterparts = [...new Set([...(a.counterparts ?? []), ...(b.counterparts ?? [])])]
  return { ...a, forms, tags: [...tags], ...(counterparts.length && { counterparts }) }
}
