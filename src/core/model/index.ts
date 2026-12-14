export const DEFAULT_DECK_ID = 'default' as const

export type JsonValue = null | boolean | number | string | readonly JsonValue[] | { readonly [key: string]: JsonValue }

/**
 * Persistable per-card scheduling snapshot. `scheduler` identifies the
 * implementation and state format; `data` is opaque to callers and must be
 * passed back unchanged to a compatible scheduler. It summarizes prior
 * reviews for scheduling, rather than storing the complete review log.
 */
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

export interface Card {
  id: string
  schemaVersion: number
  noteId: string
  deckId: string
  type: CardType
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
  readonly stateBefore: SchedulingState
  readonly stateAfter: SchedulingState
  readonly elapsedTimeMs?: number
}