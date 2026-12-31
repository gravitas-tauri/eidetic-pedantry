import type { Note } from '../model'
import type { NoteGrammar } from '../grammar'
import type { LinkEvent } from '../events'
import type { CleanedText, Lexeme } from '../lexicon'

export interface SavedLexeme {
  lexeme: Lexeme
  version: string
  inLexicon: boolean
}

export interface LexiconCheck {
  version: string
  cleanedText: Extract<CleanedText, { kind: 'word' }>
  candidateIds: string[]
  candidates?: Lexeme[]
}

export interface RefreshCounts {
  linked?: number
  changed: number
  newlyMatched: number
}

export interface AutomaticLink {
  note: Note
  check: LexiconCheck
  id: string
}

export interface LinkWrite {
  /** Apply only the guarded hint edit without recording a link decision. */
  editOnly?: boolean
  restoreLinkId?: string
  edit?: { expected: Note, note: Note, id: string, lookupGrammar?: NoteGrammar }
  check?: LexiconCheck
  event: LinkEvent
  expectedNote?: Note
  expectedId?: string
  targetText: string
  grammar?: NoteGrammar
  version?: string
}

export interface LexiconStore {
  /** Returns false if the note, decision or checked choices are stale. */
  linkBatch(items: AutomaticLink[], now: string): Promise<number>
  writeLink(change: LinkWrite): Promise<boolean>
  /** Accumulate deferred attempts and consume the totals on completion. */
  recordRefresh(language: string, version: string, result: RefreshCounts & { complete: boolean }): Promise<RefreshCounts>
  savedLexemes(): Promise<SavedLexeme[]>
  checks(): Promise<Map<string, LexiconCheck>>
  /** False means another window has already written a newer version. */
  saveLexeme(value: SavedLexeme): Promise<boolean>
  discardCheck(noteId: string, expected: LexiconCheck): Promise<void>
  /** False if the note is gone, its lookup input changed or a newer version won. */
  saveCheck(noteId: string, value: LexiconCheck): Promise<boolean>
}
