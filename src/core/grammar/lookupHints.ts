import type { Hints, NoteGrammar } from './LanguagePack'

/** Inferences affect lookup only. Resolve competing clues before applying explicit choices. */
export function lookupHints(explicit: NoteGrammar, article: Hints, clues: { placeholder?: boolean; reflexive: boolean }): Hints {
  const hints: Hints = {}
  const noun = article.pos === 'noun'
  const verb = clues.reflexive || !!clues.placeholder
  const pos = explicit.pos ?? (noun === verb ? undefined : noun ? 'noun' : 'verb')
  if (pos) hints.pos = pos
  if (explicit.gender) hints.gender = explicit.gender
  else if ((!pos || pos === 'noun') && article.gender) hints.gender = article.gender
  if (explicit.number) hints.plural = explicit.number === 'pl'
  else if ((!pos || pos === 'noun') && article.plural) hints.plural = true
  if (explicit.reflexive) hints.reflexive = explicit.reflexive === 'yes'
  else if (pos === 'verb' && clues.reflexive) hints.reflexive = true
  return hints
}
