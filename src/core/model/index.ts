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
  front: string
  back: string
  languageCode: string
  context?: string
  source?: string
  tags: string[]
}

export type CardType = 'recognition' | 'production' | 'cloze' | 'gender' | 'conjugation' | 'declension' | 'listening'

export interface CardRecord {
  id: string
  schemaVersion: number
  noteId: string
  deckId: string
  type: CardType
}

export interface Card extends CardRecord {
  schedulingState: SchedulingState
}

export interface Deck {
  id: string
  schemaVersion: number
  name: string
  languageCode: string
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