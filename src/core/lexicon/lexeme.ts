/** Parts of speech kept in the lexicon. Other parts of speech are plain vocabulary with no forms. */
export type PartOfSpeech = 'noun' | 'verb' | 'adj'

/** Noun gender. `mf` is a noun used with either gender, such as *arabe*. */
export type Gender = 'm' | 'f' | 'mf'

/**
 * A word as an abstract unit: lemma, part of speech and, for nouns, gender.
 * It carries grammar only, never meanings.
 *
 * `forms` maps a feature key (see `featureKey` in `wiktextract.ts`) to every
 * inflected form with that feature, so a feature may have several forms
 * (*travaux* and *travails*). `tags` holds flags such as `reflexive`,
 * `aux:avoir`, `irregular` and `plural-only`.
 */
export interface Lexeme {
  id: string
  lemma: string
  pos: PartOfSpeech
  gender?: Gender
  forms: Record<string, string[]>
  tags: string[]
}

/**
 * Stable lexeme ID such as `fr:livre:noun:f` or `fr:produire:verb`. It depends
 * only on these values, so a lexeme keeps its ID across lexicon updates.
 */
export function lexemeId(language: string, lemma: string, pos: PartOfSpeech, gender?: Gender): string {
  return [language, lemma, pos, ...(pos === 'noun' && gender ? [gender] : [])].join(':')
}

/** A copy with sorted feature keys and tags, so serialisation is deterministic. */
export function canonicalLexeme(lexeme: Lexeme): Lexeme {
  const forms: Record<string, string[]> = {}
  for (const key of Object.keys(lexeme.forms).sort()) forms[key] = [...lexeme.forms[key]!]
  return {
    id: lexeme.id,
    lemma: lexeme.lemma,
    pos: lexeme.pos,
    ...(lexeme.gender && { gender: lexeme.gender }),
    forms,
    tags: [...lexeme.tags].sort(),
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
  return { ...a, forms, tags: [...new Set([...a.tags, ...b.tags])] }
}

export function validLexemeId(value: unknown): value is string {
  return typeof value === 'string' && /^[a-z]{2,3}:[^:\s]+:(?:verb|adj|noun:(?:m|f|mf))$/u.test(value)
}
