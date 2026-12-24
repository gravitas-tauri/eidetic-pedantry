import type { Note } from '../model'
import type { FormChoice } from '../model/formCard'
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
  changed: number
  newlyMatched: number
}

export interface LinkWrite {
  event: LinkEvent
  expectedId?: string
  targetText: string
  grammar?: NoteGrammar
  version?: string
}

export interface FormWrite {
  note: Note
  linkId: string
  lexemeId: string
  saved?: SavedLexeme
  now: string
  expected: FormChoice[]
  changes: { key: string, requested: boolean, eventId: string, cardId?: string }[]
}

export interface LexiconStore {
  /** Returns false when the displayed choices are stale or unavailable. */
  writeFormChoices(change: FormWrite): Promise<boolean>
  /** Returns false if the note, decision or checked choices are stale. */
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
