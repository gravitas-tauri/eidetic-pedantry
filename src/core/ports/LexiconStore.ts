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
}

export interface LexiconStore {
  savedLexemes(): Promise<SavedLexeme[]>
  checks(): Promise<Map<string, LexiconCheck>>
  /** False means another window has already written a newer version. */
  saveLexeme(value: SavedLexeme): Promise<boolean>
  discardCheck(noteId: string, expected: LexiconCheck): Promise<void>
  /** False if the note is gone, its lookup input changed or a newer version won. */
  saveCheck(noteId: string, value: LexiconCheck): Promise<boolean>
}
