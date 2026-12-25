import { normaliseLemma } from '../lexicon'
import type { Lexeme } from '../lexicon'
import type { GrammarField, LanguagePack, NoteGrammar } from './LanguagePack'

/** Defaults stay separate so choosing the same value explicitly survives unlinking. */
export function resolveGrammar(fields: readonly GrammarField[], explicit?: NoteGrammar, word?: Lexeme) {
  const defaults: NoteGrammar = {}
  const conflicts = new Set<keyof NoteGrammar>()
  if (word) {
    defaults.pos = word.pos
    if (word.pos === 'noun' && (!explicit?.pos || explicit.pos === word.pos)) {
      if (word.gender) defaults.gender = word.gender
      if (word.tags.includes('plural-only')) defaults.number = 'pl'
    }
    for (const field of fields) {
      const value = explicit?.[field.key]
      const inherited = defaults[field.key]
      if (!value || !inherited || value === inherited) continue
      if ('compatible' in field && field.compatible?.(value, inherited)) continue
      conflicts.add(field.key)
    }
  }
  return { defaults, conflicts, effective: { ...defaults, ...explicit } }
}

/** Display evidence separately from inheritance. A lemma does not set the note's number. */
export function grammarWarnings(pack: LanguagePack | undefined, text: string, explicit?: NoteGrammar, word?: Lexeme) {
  const warnings = new Map<keyof NoteGrammar, string>()
  if (!word || !explicit || !pack) return warnings
  const { conflicts, defaults } = resolveGrammar(pack.fields, explicit, word)
  for (const field of pack.fields) {
    const inherited = defaults[field.key]
    if (inherited && conflicts.has(field.key)) {
      warnings.set(field.key, 'The linked word gives ' + field.choices[inherited] + '. Choose the default to clear your override, or check which word is linked.')
    }
  }
  if (word.pos !== 'noun' || !explicit.number || word.tags.includes('plural-only')) return warnings
  const input = pack.clean(text, explicit)
  if (input.kind !== 'word') return warnings
  const plurals = pack.plurals(word)
  const spelling = normaliseLemma(input.lemma)
  const matchesLemma = spelling === normaliseLemma(word.lemma)
  const matchesPlural = plurals.some(form => spelling === normaliseLemma(form))
  if (explicit.number === 'pl' && matchesLemma && plurals.length && !matchesPlural) {
    warnings.set('number', 'The linked word lists ' + plurals.join(', ') + ' as plural. Change the target text or clear the plural selection.')
  } else if (explicit.number === 'sg' && !matchesLemma && matchesPlural) {
    warnings.set('number', 'This is a plural of ' + word.lemma + '. Select plural or change the target text.')
  }
  return warnings
}
