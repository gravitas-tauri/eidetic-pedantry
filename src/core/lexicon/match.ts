import { normaliseLemma } from './normalise'
import type { CleanedText, Hints, LanguagePack, NoteGrammar } from '../grammar'
import type { Lexeme } from './lexeme'
import { classOf } from './identity'
import { compare } from './build'

function fits(lexeme: Lexeme, hints: Hints): boolean {
  if (hints.pos && lexeme.pos !== hints.pos) return false
  const field = classOf(lexeme)
  if (!field) return true
  const hint = hints[field.key]
  const value = lexeme[field.key]
  if (!hint || !value) return true
  return field.compatible?.(hint, value) ?? hint === value
}

type Query = Extract<CleanedText, { kind: 'word' }>

function spellings(lexeme: Lexeme, pack: LanguagePack, hints: Hints) {
  return hints.plural ? [lexeme.lemma, ...pack.plurals(lexeme)] : [lexeme.lemma]
}

export function matchesWord(lexeme: Lexeme, pack: LanguagePack, query: Query): boolean {
  const target = normaliseLemma(query.lemma)
  return spellings(lexeme, pack, query.hints).some(text => normaliseLemma(text) === target)
}

/** Accents outrank grammatical hints. Never discard an alternative. */
export function rankCandidates(candidates: readonly Lexeme[], hints: Hints, spelling?: { pack: LanguagePack, text: string }): Lexeme[] {
  const exact = spelling?.text.normalize('NFC').toLowerCase()
  const score = (word: Lexeme) => {
    const forms = hints.plural && spelling ? spelling.pack.plurals(word) : []
    const matches = [word.lemma, ...forms].some(text => text.normalize('NFC').toLowerCase() === exact)
    const plural = exact && forms.some(form => normaliseLemma(form) === normaliseLemma(exact))
    return (matches ? 4 : 0) + (fits(word, hints) ? 2 : 0) + (plural ? 1 : 0)
  }
  return [...candidates].sort((a, b) => score(b) - score(a) || compare(a.id, b.id))
}

export type CoverageStatus = 'found' | 'several' | 'not-a-word' | 'not-found' | 'disagreement'

export interface Coverage {
  status: CoverageStatus
  /** For a disagreement, what the note says and what the lexicon has. */
  detail?: string
}

/**
 * How a note's cleaned target text fares against its candidates (every matching
 * lemma or recorded plural). A disagreement means the note's part of
 * speech or noun class conflicts with every candidate. Otherwise `found` means
 * exactly one candidate: hints rank candidates but never remove one, so *la
 * livre* has several matches even though its article points to one.
 */
export function classifyCoverage(cleaned: CleanedText, candidates: readonly Lexeme[]): Coverage {
  if (cleaned.kind === 'not-a-word') return { status: 'not-a-word' }
  if (!candidates.length) return { status: 'not-found' }
  const { hints } = cleaned
  const samePos = hints.pos ? candidates.filter((lexeme) => lexeme.pos === hints.pos) : [...candidates]
  if (!samePos.length) {
    return { status: 'disagreement', detail: `note says ${hints.pos}, lexicon has ${describe(candidates)}` }
  }
  const fitting = samePos.filter((lexeme) => fits(lexeme, hints))
  if (!fitting.length) {
    const field = classOf(samePos[0]!)!
    const hint = hints[field.key]!
    return { status: 'disagreement', detail: `note says ${field.abbreviations[hint] ?? hint}, lexicon has ${describe(samePos)}` }
  }
  return { status: candidates.length === 1 ? 'found' : 'several' }
}

function describe(lexemes: readonly Lexeme[]): string {
  const labels = lexemes.map(word => {
    const field = classOf(word)
    const value = field && word[field.key]
    return field && value ? `${word.pos} ${field.abbreviations[value]}` : word.pos
  })
  return [...new Set(labels)].join(', ')
}

/** Automatic selection uses explicit evidence only. Keep the ranked list for manual review. */
export function compatibleCandidates(pack: LanguagePack, candidates: readonly Lexeme[], grammar?: NoteGrammar) {
  return candidates.filter(word => {
    if (!grammar) return true
    if (!fits(word, { pos: grammar.pos, gender: grammar.gender })) return false
    if (grammar.number === 'sg' && word.tags.includes('plural-only')) return false
    if (grammar.separable && !pack.mixedSeparability?.(word)) {
      const opposite = grammar.separable === 'yes' ? 'inseparable' : 'separable'
      if (word.tags.includes(opposite)) return false
    }
    if (grammar.reflexive === 'yes' && word.tags.includes('non-reflexive')) return false
    return grammar.reflexive !== 'no' || !word.tags.includes('reflexive-only')
  })
}
