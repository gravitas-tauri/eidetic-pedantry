import { DEFAULT_DECK_ID } from '../model'
import type { Card, Deck, Note, Review } from '../model'
import type { Scheduler } from '../scheduler'

interface EventBase {
  readonly id: string
  readonly schemaVersion: 1
  /** UTC ISO timestamp with millisecond precision. */
  readonly timestamp: string
}

export type Event = EventBase & (
  | { readonly type: 'noteAdded'; readonly note: Note }
  | { readonly type: 'noteEdited'; readonly note: Note }
  | { readonly type: 'noteDeleted'; readonly noteId: string }
  | { readonly type: 'cardAdded'; readonly card: Card }
  | { readonly type: 'cardReviewed'; readonly review: Review }
  | { readonly type: 'reviewUndone'; readonly reviewEventId: string }
  | { readonly type: 'deckChanged'; readonly deck: Deck }
)

export interface DerivedState {
  readonly notes: readonly Note[]
  readonly cards: readonly Card[]
  readonly decks: readonly Deck[]
  /** Original active review records; their snapshots describe the original review. */
  readonly reviews: readonly Review[]
}

function canonical(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonical).join(',')}]`
  if (value !== null && typeof value === 'object') {
    const object = value as Record<string, unknown>
    return `{${Object.keys(object).sort().map(key => `${JSON.stringify(key)}:${canonical(object[key])}`).join(',')}}`
  }
  return JSON.stringify(value) ?? 'undefined'
}

/**
 * Union two logs, ordering by timestamp then ID and deduplicating equal events.
 * Conflicting contents for the same ID or invalid event metadata are rejected;
 * neither input is modified and the returned events do not share their data.
 * This does not resolve causal ordering or conflicting edits from different IDs:
 * the reducer can still reject a merged log with invalid references.
 */
export function mergeEvents(first: readonly Event[], second: readonly Event[]): Event[] {
  return structuredClone(normalizeEvents([...first, ...second]))
}

function normalizeEvents(log: readonly Event[]): Event[] {
  const unique = new Map<string, Event>()
  for (const event of log) {
    if (event.schemaVersion !== 1 || !event.id || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(event.timestamp) || !Number.isFinite(Date.parse(event.timestamp)) || new Date(event.timestamp).toISOString() !== event.timestamp) {
      throw new Error('Invalid event metadata')
    }
    const existing = unique.get(event.id)
    if (existing && canonical(existing) !== canonical(event)) throw new Error(`Conflicting event ID: ${event.id}`)
    unique.set(event.id, event)
  }
  return [...unique.values()].sort((a, b) => a.timestamp < b.timestamp ? -1 : a.timestamp > b.timestamp ? 1 : a.id < b.id ? -1 : a.id > b.id ? 1 : 0)
}

/**
 * Rebuild state without modifying the log. Events are ordered by UTC timestamp
 * then event ID; identical IDs must have identical contents or replay fails.
 * Undo targets a review event ID, regardless of where the undo appears in the
 * input. Reviews are recalculated from each card's initial state, not from
 * their historical snapshots. The supplied scheduler must support those states.
 * Invalid references fail rather than silently discarding user data.
 * Producers must ensure dependencies sort before their dependants, including
 * events created in the same millisecond; IDs are only a tie-breaker, not a
 * causal clock. Cross-device clock skew can therefore require conflict handling.
 */
export function reduceEvents(log: readonly Event[], scheduler: Scheduler): DerivedState {
  const events = normalizeEvents(log)
  const unique = new Map(events.map(event => [event.id, event]))
  const undone = new Set<string>()
  for (const event of events) {
    if (event.type === 'reviewUndone') {
      if (unique.get(event.reviewEventId)?.type !== 'cardReviewed') throw new Error('Undo references unknown review event')
      undone.add(event.reviewEventId)
    }
  }

  const notes = new Map<string, Note>()
  const cards = new Map<string, Card>()
  const decks = new Map<string, Deck>()
  const reviews: Review[] = []
  for (const event of events) {
    switch (event.type) {
      case 'noteAdded':
        if (notes.has(event.note.id)) throw new Error('Note already exists')
        notes.set(event.note.id, structuredClone(event.note))
        break
      case 'noteEdited':
        if (!notes.has(event.note.id)) throw new Error('Note does not exist')
        notes.set(event.note.id, structuredClone(event.note))
        break
      case 'noteDeleted':
        if (!notes.delete(event.noteId)) throw new Error('Note does not exist')
        for (const [id, card] of cards) if (card.noteId === event.noteId) cards.delete(id)
        break
      case 'cardAdded':
        if (cards.has(event.card.id) || !notes.has(event.card.noteId)) throw new Error('Invalid card addition')
        cards.set(event.card.id, structuredClone(event.card))
        break
      case 'cardReviewed': {
        const card = cards.get(event.review.cardId)
        if (!card || event.review.timestamp !== event.timestamp) throw new Error('Invalid card review')
        if (!undone.has(event.id)) {
          card.schedulingState = scheduler.review(card.schedulingState, event.review.grade, event.review.timestamp)
          reviews.push(structuredClone(event.review))
        }
        break
      }
      case 'reviewUndone':
        break
      case 'deckChanged':
        if (event.deck.id === DEFAULT_DECK_ID && decks.has(DEFAULT_DECK_ID) && decks.get(DEFAULT_DECK_ID)!.languageCode !== event.deck.languageCode) {
          throw new Error('Default deck language cannot be changed')
        }
        decks.set(event.deck.id, structuredClone(event.deck))
        break
      default:
        throw new Error('Unknown event type')
    }
  }
  return { notes: [...notes.values()], cards: [...cards.values()], decks: [...decks.values()], reviews }
}