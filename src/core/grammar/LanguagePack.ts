import { type InflectedFormResult } from './inflectedForms'
import type { Lexeme, PartOfSpeech } from '../lexicon'

/** Optional persisted attributes. Only the pack defines their values and use. */
export const nounFeatureKeys = ['gender'] as const
export type NounFeatures = Partial<Record<typeof nounFeatureKeys[number], string>>

/** The learner's description of this particular use, independent of any link. */
export interface NoteGrammar extends NounFeatures {
  pos?: PartOfSpeech
  number?: 'sg' | 'pl'
  reflexive?: 'yes' | 'no'
  separable?: 'yes' | 'no'
  literal?: 'yes'
}

export interface NounClassField {
  key: keyof NounFeatures
  label: string
  choices: Readonly<Record<string, string>>
  abbreviations: Readonly<Record<string, string>>
  compatible?(hint: string, value: string): boolean
}

export type GrammarField = NounClassField | {
  key: Exclude<keyof NoteGrammar, keyof NounFeatures>
  label: string
  choices: Readonly<Record<string, string>>
}

export interface Hints extends NounFeatures {
  pos?: PartOfSpeech
  plural?: boolean
  alternatives?: 'feminine-or-plural' | 'masculine-or-neuter'
  reflexive?: boolean
}

export type CleanedText =
  | { kind: 'word'; lemma: string; hints: Hints }
  | { kind: 'not-a-word' }

export interface TargetContent {
  error?: string
  targetText: string
  grammar?: NoteGrammar
}

export interface LanguagePack {
  readonly legacyPluralCue?: string
  readonly headings: Record<string, string>
  cues(features: string, word: Lexeme | undefined, answers: string[], storedPrompt: string): {
    lines: string[], subject?: string, lemma?: string, detail?: string
  } | undefined
  readonly practice: {
    readonly tenses: Record<string, string>
    readonly cases?: Record<string, string>
    readonly strengths?: Record<string, string>
  }
  definiteArticle(word: Lexeme, plural: boolean, grammaticalCase?: string): string | undefined
  inflectedForms(word: Lexeme): InflectedFormResult[]
  code: string
  fields: readonly GrammarField[]
  hasAlternatives(text: string): boolean
  pairedNouns?(text: string, onConflict?: (reason: string) => void): { m: string; f: string; hints?: Partial<Record<'m' | 'f', Pick<NoteGrammar, 'number'>>> } | undefined
  adjectiveAlternatives?(text: string): { lemma: string; forms: [string, string][] } | undefined
  mixedSeparability?(word: Lexeme): boolean
  extract(targetText: string, onConflict?: (reason: string) => void): TargetContent
  clean(targetText: string, grammar?: NoteGrammar): CleanedText
  plurals(lexeme: Lexeme): readonly string[]
  fromWiktextract(record: unknown, mode?: 'noun-candidate'): Conversion
  /** Compact only after all source entries with the same ID have been merged. */
  compact?(lexeme: Lexeme): Lexeme
}

/** Why a Wiktextract record is not kept. */
export type SkipReason =
  | 'not-an-entry'
  | 'other-language'
  | 'other-part-of-speech'
  | 'inflected-form'
  | 'multi-word'
  | 'missing-noun-class'

export type Conversion =
  | { kind: 'kept'; lexeme: Lexeme; unmapped: string[] }
  | { kind: 'skipped'; reason: SkipReason }
  | { kind: 'bad'; reason: string }
