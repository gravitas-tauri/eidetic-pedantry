import type { NoteGrammar, InflectedFormSelection } from '../grammar'

export function deckNameKey(name: string): string {
  return name.trim().toLowerCase()
}

export const DEFAULT_DECK_ID = 'default' as const

export type JsonValue = null | boolean | number | string | readonly JsonValue[] | { readonly [key: string]: JsonValue }

/** Opaque scheduling state derived during replay. */
export interface SchedulingState {
  readonly scheduler: string
  readonly data: JsonValue
}

export interface Note {
  id: string
  schemaVersion: number
  targetText: string
  grammar?: NoteGrammar
  meaning: string
  deckId: string
  context?: string
  source?: string
  tags: string[]
}

export type CardType = 'recognition' | 'production' | 'cloze' | 'gender' | InflectedFormSelection['kind'] | 'listening'

export type DefaultCardType = 'recognition' | 'production'

export function validDefaultCardTypes(value: unknown): value is DefaultCardType[] {
  return Array.isArray(value) && value.length > 0 && value.length <= 2 &&
    value.every(type => type === 'recognition' || type === 'production') && new Set(value).size === value.length
}

export interface FormQuestion {
  lexemeId: string
  features: string
  prompt: string
  answers: string[]
}

export interface CardRecord {
  form?: FormQuestion
  id: string
  schemaVersion: number
  noteId: string
  type: CardType
}

export interface Card extends CardRecord {
  /** Legacy editor choice retained for replay only. Study selects by criteria. */
  requested?: boolean
  schedulingState: SchedulingState
}

export function validDeckDescription(value: unknown): boolean {
  return typeof value === 'string' && value.length > 0 && value === value.trim()
}

export interface Deck extends LanguagePair {
  id: string
  schemaVersion: number
  name: string
  description?: string
  cardTypes?: DefaultCardType[]
}

export interface Language {
  code: string
  name: string
}

export type Grade = 'again' | 'hard' | 'good' | 'easy'

export interface Review {
  readonly id: string
  readonly schemaVersion: number
  readonly cardId: string
  readonly timestamp: string
  readonly grade: Grade
  readonly elapsedTimeMs?: number
}
export interface LanguagePair {
  targetLanguageCode: string
  baseLanguageCode: string
}

export const languages: readonly Language[] = [
  { code: 'en', name: 'English' },
  { code: 'fr', name: 'French' },
  { code: 'de', name: 'German' },
  { code: 'it', name: 'Italian' },
  { code: 'es', name: 'Spanish' },
]

export function languageName(code: string) {
  return languages.find(language => language.code === code)?.name
}

export function validPair(pair: LanguagePair): boolean {
  return pair.targetLanguageCode !== pair.baseLanguageCode &&
    !!languageName(pair.targetLanguageCode) && !!languageName(pair.baseLanguageCode)
}

export function samePair(a: LanguagePair, b: LanguagePair): boolean {
  return a.targetLanguageCode === b.targetLanguageCode && a.baseLanguageCode === b.baseLanguageCode
}

export function cardTypeName(type: CardType) {
  return type.charAt(0).toUpperCase() + type.slice(1)
}

export function cardSides(card: Pick<CardRecord, 'type' | 'form' | 'noteId'>, note?: Note, deck?: Deck) {
  if (!note || !deck || card.noteId !== note.id || note.deckId !== deck.id || !validPair(deck)) return null
  const target = { text: note.targetText, code: deck.targetLanguageCode }
  const base = { text: note.meaning, code: deck.baseLanguageCode }
  if (card.form) return {
    prompt: { text: card.form.prompt, code: target.code },
    answer: { text: card.form.answers.join(', '), code: target.code },
  }
  if (card.type === 'recognition') return { prompt: target, answer: base }
  if (card.type === 'production') return { prompt: base, answer: target }
  return null
}
