import type { LinkEvent } from '../events'
import { grammarWarnings, targetContent, type LanguagePack, type NoteGrammar } from '../grammar'
import type { Note } from '../model'
import type { LexiconCheck, SavedLexeme } from '../ports/LexiconStore'
import type { Lexeme } from './lexeme'
import { compatibleCandidates, matchesWord, rankCandidates } from './match'
import { normaliseLemma } from './normalise'

type Content = Pick<Note, 'targetText' | 'grammar'>

export function contradictedHints(pack: LanguagePack, note: Content, word: Lexeme) {
  const hints = note.grammar
  const conflicts = new Set(grammarWarnings(pack, note.targetText, hints, word).keys())
  for (const key of Object.keys(hints ?? {}) as (keyof NoteGrammar)[]) {
    if (key === 'literal') continue
    if ((word.pos !== 'verb' && (key === 'reflexive' || key === 'separable')) ||
      (word.pos === 'verb' && (key === 'gender' || key === 'number')) ||
      !compatibleCandidates(pack, [word], { [key]: hints![key] }).length) conflicts.add(key)
  }
  return conflicts
}

export function remainingHints(pack: LanguagePack, note: Content, word: Lexeme) {
  const grammar = { ...note.grammar }
  for (const key of contradictedHints(pack, note, word)) delete grammar[key]
  return Object.keys(grammar).length ? grammar : undefined
}

// A removed hint can change ranking without changing which files and forms were searched.
export function rerankCheck<T extends LexiconCheck>(pack: LanguagePack, note: Content, check: T): T {
  const cleanedText = pack.clean(note.targetText, note.grammar)
  const before = check.cleanedText
  if (!check.candidates || cleanedText.kind !== 'word' || before.lemma !== cleanedText.lemma ||
    !!before.hints.plural !== !!cleanedText.hints.plural) return check
  const candidates = rankCandidates(check.candidates, cleanedText.hints, { pack, text: cleanedText.lemma })
  return { ...check, cleanedText, candidates, candidateIds: candidates.map(word => word.id) }
}

export function automaticMatch(pack: LanguagePack, text: string, grammar: NoteGrammar | undefined, words: readonly Lexeme[]) {
  const input = pack.clean(text, grammar)
  if (input.kind !== 'word' || pack.hasAlternatives(pack.extract(text).targetText) || !words.length) return { kind: 'none' } as const
  // Older notes can contain labels that current capture rejects.
  if (targetContent(pack.code, text, grammar).error) return { kind: 'conflict' } as const
  const { hints, lemma } = input
  const evidence: NoteGrammar = { ...grammar, pos: hints.pos, gender: hints.gender }
  if (hints.reflexive !== undefined) evidence.reflexive = hints.reflexive ? 'yes' : 'no'
  if (hints.plural && !hints.alternatives) evidence.number = 'pl'
  const compatible = compatibleCandidates(pack, words, evidence).filter(word => {
    if (hints.alternatives === 'masculine-or-neuter' && word.gender === 'f') return false
    if (hints.alternatives === 'feminine-or-plural' && !grammar?.gender && word.gender && word.gender !== 'f' &&
      !word.tags.includes('plural-only') && !pack.plurals(word).some(form => normaliseLemma(form) === normaliseLemma(lemma))) return false
    if (contradictedHints(pack, { targetText: text, grammar }, word).size) return false
    return !grammarWarnings(pack, text, evidence, word).has('number')
  })
  if (compatible.length === 1) return { kind: 'single', word: compatible[0]! } as const
  return { kind: compatible.length ? 'several' : 'conflict' } as const
}

export function linkedWarning(pack: LanguagePack, note: Content, word: Lexeme) {
  const input = pack.clean(note.targetText, note.grammar)
  if (input.kind !== 'word' || !matchesWord(word, pack, { ...input, hints: { ...input.hints, plural: true } })) return 'mismatch'
  if (contradictedHints(pack, note, word).size) return 'conflict'
}

export function grammarDecision(pack: LanguagePack, note: Content, decision?: LinkEvent, saved?: SavedLexeme, check?: LexiconCheck) {
  if (decision?.type === 'noteLinked') {
    const warning = !saved || saved.lexeme.id !== decision.lexemeId ? 'missing'
      : !saved.inLexicon ? 'removed' : linkedWarning(pack, note, saved.lexeme)
    return { kind: warning ? 'choice' : 'linked', warning, review: !!warning } as const
  }
  const input = pack.clean(note.targetText, note.grammar)
  if (input.kind !== 'word' || pack.hasAlternatives(pack.extract(note.targetText).targetText)) return { kind: 'not-a-word', review: false } as const
  const current = check && JSON.stringify(check.cleanedText) === JSON.stringify(input) ? check : undefined
  if (decision) return { kind: 'unlinked', review: !!current?.candidates?.length } as const
  if (!current || (current.candidateIds.length && !current.candidates)) return { kind: 'unchecked', review: false } as const
  const match = automaticMatch(pack, note.targetText, note.grammar, current.candidates ?? [])
  if (match.kind === 'single') return { kind: 'automatic', word: match.word, review: false } as const
  return { kind: match.kind === 'none' ? 'unmatched' : 'choice', review: match.kind !== 'none' } as const
}
