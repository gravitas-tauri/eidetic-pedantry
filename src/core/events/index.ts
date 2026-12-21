import { validGrammar, validLexemeId } from '../lexicon'
import { DEFAULT_DECK_ID, validPair, samePair } from '../model'
import type { Card, CardRecord, Deck, Note, Review } from '../model'
import type { Scheduler } from '../scheduler'

interface EventBase {
  readonly id: string
  readonly schemaVersion: 1
  /** UTC ISO timestamp with millisecond precision. */
  readonly timestamp: string
}

export type LinkEvent = EventBase & { readonly noteId: string } & (
  | { readonly type: 'noteLinked'; readonly lexemeId: string; readonly side: 'target'; readonly via: 'person' | 'import' }
  | { readonly type: 'noteUnlinked' }
  | { readonly type: 'noteLinkDeclined' }
)

export type Event = LinkEvent | EventBase & (
  | { readonly type: 'noteAdded'; readonly note: Note }
  | { readonly type: 'noteEdited'; readonly note: Note }
  | { readonly type: 'noteDeleted'; readonly noteId: string }
  | { readonly type: 'cardAdded'; readonly card: CardRecord }
  | { readonly type: 'cardReviewed'; readonly review: Review }
  | { readonly type: 'reviewUndone'; readonly reviewEventId: string }
  | { readonly type: 'deckChanged'; readonly deck: Deck }
  | { readonly type: 'deckDeleted'; readonly deckId: string }
)

export interface DerivedState {
  readonly links: ReadonlyMap<string, LinkEvent>
  readonly notes: readonly Note[]
  readonly cards: readonly Card[]
  readonly decks: readonly Deck[]
  /** Active reviews in replay order. */
  readonly reviews: readonly Review[]
}

/** Why replay rejected an event. */
export type ReplayReason =
  | 'invalidMetadata'
  | 'conflictingId'
  | 'undoUnknownReview'
  | 'noteExists'
  | 'editMissingNote'
  | 'deleteMissingNote'
  | 'invalidCardAddition'
  | 'reviewMissingCard'
  | 'reviewTimeMismatch'
  | 'reviewRejected'
  | 'invalidDeck'
  | 'deckLanguageChange'
  | 'unknownType'

/** Replay rejected an event. Carries no note content, only the event ID and reason. */
export class ReplayError extends Error {
  constructor(
    message: string,
    readonly reason: ReplayReason,
    readonly eventId: string,
    readonly detail?: { readonly from: string; readonly to: string },
    /** The underlying failure, such as a scheduler exception. */
    readonly cause?: unknown,
  ) {
    super(message)
    this.name = 'ReplayError'
  }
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
      throw new ReplayError('Invalid event metadata', 'invalidMetadata', typeof event.id === 'string' ? event.id : '')
    }
    // Structural typing allows a derived card to be passed as a card record.
    if ((event.type === 'cardAdded' && 'schedulingState' in event.card)
      || (event.type === 'cardReviewed' && ('stateBefore' in event.review || 'stateAfter' in event.review))) {
      throw new ReplayError('Scheduling state cannot be stored in events', 'invalidMetadata', event.id)
    }
    const existing = unique.get(event.id)
    if (existing && canonical(existing) !== canonical(event)) throw new ReplayError(`Conflicting event ID: ${event.id}`, 'conflictingId', event.id)
    unique.set(event.id, event)
  }
  return [...unique.values()].sort((a, b) => a.timestamp < b.timestamp ? -1 : a.timestamp > b.timestamp ? 1 : a.id < b.id ? -1 : a.id > b.id ? 1 : 0)
}

/**
 * Rebuild state without modifying the log. Events are ordered by UTC timestamp
 * then event ID; identical IDs must have identical contents or replay fails.
 * Undo targets a review event ID, regardless of where the undo appears in the
 * input. Replay initializes each card at its cardAdded timestamp.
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
      if (unique.get(event.reviewEventId)?.type !== 'cardReviewed') throw new ReplayError('Undo references unknown review event', 'undoUnknownReview', event.id)
      undone.add(event.reviewEventId)
    }
  }

  const links = new Map<string, LinkEvent>()
  const notes = new Map<string, Note>()
  const cards = new Map<string, Card>()
  const retired = new Set<string>()
  const used = new Set<string>()
  const decks = new Map<string, Deck>()
  const reviews: Review[] = []
  for (const event of events) {
    switch (event.type) {
      case 'noteAdded':
      case 'noteEdited': {
        const note = event.note
        const current = notes.get(note.id)
        if (event.type === 'noteEdited' && !current) throw new ReplayError('Note does not exist', 'editMissingNote', event.id)
        if (event.type === 'noteAdded' && current) throw new ReplayError('Note already exists', 'noteExists', event.id)
        if (note.schemaVersion !== 2 || !note.targetText?.trim() || !note.meaning?.trim() || 'languageCode' in note) {
          throw new ReplayError('Invalid note', 'invalidMetadata', event.id)
        }
        if (!decks.has(note.deckId) || (current && current.deckId !== note.deckId)) {
          throw new ReplayError('Invalid note deck', 'invalidDeck', event.id)
        }
        if ('grammar' in note && !validGrammar(note.grammar, decks.get(note.deckId)!.targetLanguageCode)) {
          throw new ReplayError('Invalid note grammar', 'invalidMetadata', event.id)
        }
        used.add(note.deckId)
        notes.set(note.id, structuredClone(note))
        break
      }
      case 'noteLinked':
      case 'noteLinkDeclined':
      case 'noteUnlinked': {
        const note = notes.get(event.noteId)
        if (!note || (event.type === 'noteLinked' && (
          event.side !== 'target' || !['person', 'import'].includes(event.via)
          || !validLexemeId(event.lexemeId) || !event.lexemeId.startsWith(decks.get(note.deckId)!.targetLanguageCode + ':')
        ))) throw new ReplayError('Invalid note link', 'invalidMetadata', event.id)
        links.set(event.noteId, structuredClone(event))
        break
      }
      case 'noteDeleted':
        links.delete(event.noteId)
        if (!notes.delete(event.noteId)) throw new ReplayError('Note does not exist', 'deleteMissingNote', event.id)
        for (const [id, card] of cards) if (card.noteId === event.noteId) cards.delete(id)
        break
      case 'cardAdded':
        if (event.card.schemaVersion !== 2 || 'deckId' in event.card || cards.has(event.card.id) || !notes.has(event.card.noteId)) throw new ReplayError('Invalid card addition', 'invalidCardAddition', event.id)
        cards.set(event.card.id, { ...event.card, schedulingState: scheduler.initialState(event.timestamp) })
        break
      case 'cardReviewed': {
        const card = cards.get(event.review.cardId)
        if (!card) throw new ReplayError('Invalid card review', 'reviewMissingCard', event.id)
        if (event.review.timestamp !== event.timestamp) throw new ReplayError('Invalid card review', 'reviewTimeMismatch', event.id)
        if (!undone.has(event.id)) {
          try {
            card.schedulingState = scheduler.review(card.schedulingState, event.review.grade, event.review.timestamp)
          } catch (error) {
            const reason = error instanceof Error ? `: ${error.message}` : ''
            throw new ReplayError(`Scheduler rejected review${reason}`, 'reviewRejected', event.id, undefined, error)
          }
          reviews.push(structuredClone(event.review))
        }
        break
      }
      case 'reviewUndone':
        break
      case 'deckDeleted': {
        const id = event.deckId
        if (id === DEFAULT_DECK_ID || !decks.has(id) || [...notes.values()].some(note => note.deckId === id)) {
          throw new ReplayError('Cannot delete deck', 'invalidDeck', event.id)
        }
        decks.delete(id)
        retired.add(id)
        break
      }
      case 'deckChanged': {
        const deck = event.deck
        if (!deck.id || retired.has(deck.id) || deck.schemaVersion !== 2 || !validPair(deck) || 'languageCode' in deck) {
          throw new ReplayError('Invalid deck languages', 'invalidDeck', event.id)
        }
        const previous = decks.get(deck.id)
        if (previous && used.has(deck.id) && !samePair(previous, deck)) {
          const key = previous.targetLanguageCode === deck.targetLanguageCode ? 'baseLanguageCode' : 'targetLanguageCode'
          throw new ReplayError('Deck languages are fixed', 'deckLanguageChange', event.id, { from: previous[key], to: deck[key] })
        }
        decks.set(deck.id, structuredClone(deck))
        break
      }
      default:
        throw new ReplayError('Unknown event type', 'unknownType', (event as Event).id)
    }
  }
  return { links, notes: [...notes.values()], cards: [...cards.values()], decks: [...decks.values()], reviews }
}