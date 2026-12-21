import type { CleanedText, Lexeme, LexiconManifest } from '../lexicon'

/** Always label results with the version actually read, including after a retry. */
export type LexiconResult<T> =
  | { kind: 'ok'; version: string; value: T }
  | { kind: 'offline' | 'unavailable' }

export interface Lexicon {
  /** Check for updates. A failed check leaves the last usable manifest intact. */
  manifest(language: string): Promise<LexiconResult<LexiconManifest>>
  /** The latest validated manifest, including one recovered after a file 404. */
  currentManifest(language: string): LexiconManifest | undefined
  candidates(language: string, cleaned: CleanedText): Promise<LexiconResult<Lexeme[]>>
  /** Only a successful lookup can establish that a saved ID has disappeared. */
  lexeme(id: string): Promise<LexiconResult<Lexeme | null>>
}
