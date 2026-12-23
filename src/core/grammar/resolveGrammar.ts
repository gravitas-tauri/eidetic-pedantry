import type { Lexeme } from '../lexicon'
import type { GrammarField, NoteGrammar } from './LanguagePack'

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
