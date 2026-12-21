import type { Gender, Lexeme, PartOfSpeech } from '../lexicon'

/** The learner's description of this particular use, independent of any link. */
export interface NoteGrammar {
  pos?: PartOfSpeech
  gender?: Gender
  number?: 'sg' | 'pl'
}

export interface GrammarField {
  key: keyof NoteGrammar
  label: string
  choices: Readonly<Record<string, string>>
}

export interface Hints {
  pos?: PartOfSpeech
  gender?: Gender
  plural?: boolean
  reflexive?: boolean
}

export type CleanedText =
  | { kind: 'word'; lemma: string; hints: Hints }
  | { kind: 'not-a-word' }

export interface TargetContent {
  targetText: string
  grammar?: NoteGrammar
}

export interface LanguagePack {
  code: string
  fields: readonly GrammarField[]
  extract(targetText: string): TargetContent
  clean(targetText: string, grammar?: NoteGrammar): CleanedText
  plurals(lexeme: Lexeme): readonly string[]
  fromWiktextract(record: unknown): Conversion
}

/** Why a Wiktextract record is not kept. */
export type SkipReason =
  | 'not-an-entry'
  | 'other-language'
  | 'other-part-of-speech'
  | 'inflected-form'
  | 'multi-word'
  | 'no-gender'

export type Conversion =
  | { kind: 'kept'; lexeme: Lexeme; unmapped: string[] }
  | { kind: 'skipped'; reason: SkipReason }
  | { kind: 'bad'; reason: string }
