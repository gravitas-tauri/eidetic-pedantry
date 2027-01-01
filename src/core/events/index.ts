import { validFilter, type Selection } from '../selection/saved'
import { validFormCard } from '../model/formCard'
import { canonical, orderedHistoryHeads, orderingTime, LogError, normalizeLog, validTime } from '../log'
import { sameGrammar, validGrammar, validLexemeId } from '../lexicon'
import { validPair, samePair, validDeckDescription, validDefaultCardTypes } from '../model'
import type { Card, CardRecord, Deck, Note, Review } from '../model'
import { applySeparations, deckIdsOf, deckRecords, numberNames } from './decks'
import type { Scheduler } from '../scheduler'

type Envelope<T> = {
  readonly id: string
  /** UTC ISO timestamp with millisecond precision. */
  readonly timestamp: string
} & (
  | { readonly schemaVersion: 1 }
  | ({ readonly schemaVersion: 2; readonly parentIds: readonly string[] } & T)
)

type EventBase = Envelope<{ readonly reportedAt: string }>
type ReviewEvent = Envelope<{ readonly reportedAt?: never }> & { readonly type: 'cardReviewed'; readonly review: Review }

export type LinkEvent = EventBase & { readonly noteId: string } & (
  | { readonly type: 'noteLinked'; readonly lexemeId: string; readonly side: 'target'; readonly via: 'person' | 'import' }
  | { readonly type: 'noteUnlinked' }
  | { readonly type: 'noteLinkDeclined' }
)

export type Event = ReviewEvent | LinkEvent | EventBase & (
  | { readonly type: 'noteAdded'; readonly note: Note }
  | { readonly type: 'noteEdited'; readonly note: Note }
  | { readonly type: 'noteDeleted'; readonly noteId: string }
  | { readonly type: 'filterSaved' | 'filterDeleted'; readonly filter: Selection }
  | { readonly type: 'formChoiceChanged'; readonly cardId: string; readonly requested: boolean }
  | { readonly type: 'cardAdded'; readonly card: CardRecord }
  | { readonly type: 'reviewUndone'; readonly reviewEventId: string }
  | { readonly type: 'deckChanged'; readonly deck: Deck }
  | { readonly type: 'deckDeleted'; readonly deckId: string }
  /** The event `eventId` means another deck than the one that kept `deckId`. */
  | { readonly type: 'deckSeparated'; readonly eventId: string; readonly deckId: string; readonly newDeckId: string }
)

export interface DerivedState {
  readonly links: ReadonlyMap<string, LinkEvent>
  readonly notes: readonly Note[]
  readonly cards: readonly Card[]
  /** In order of creation, each with a distinct name. */
  readonly decks: readonly Deck[]
  /** Active reviews in order of actual review time, then event ID. */
  readonly reviews: readonly Review[]
}

/** Why replay rejected an event. */
export type ReplayReason =
  | 'invalidMetadata'
  | 'invalidAncestry'
  | 'conflictingId'
  | 'undoUnknownReview'
  | 'noteExists'
  | 'editMissingNote'
  | 'deleteMissingNote'
  | 'reusedCardId'
  | 'invalidCardAddition'
  | 'reviewMissingCard'
  | 'reviewTimeMismatch'
  | 'reviewRejected'
  | 'deleteMissingDeck'
  | 'blankDeckName'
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
  try {
    const events = normalizeLog(log, validateEvent)
    if (events.some(event => event.schemaVersion === 2)) {
      const byId = new Map(events.map(event => [event.id, event]))
      for (const event of events) {
        if (event.type !== 'deckSeparated') continue
        const separated = byId.get(event.eventId)
        if (!separated || !deckIdsOf(separated).includes(event.deckId)) {
          // noinspection ExceptionCaughtLocallyJS
          throw new LogError('invalidAncestry', event.id)
        }
      }
      orderedHistoryHeads(applySeparations(events).map(eventChange))
    }
    return events
  } catch (error) {
    if (!(error instanceof LogError)) throw error
    if (error.reason === 'conflictingId') {
      throw new ReplayError(`Conflicting event ID: ${error.id}`, 'conflictingId', error.id)
    }
    if (error.reason === 'invalidAncestry') throw new ReplayError('Invalid event ancestry', 'invalidAncestry', error.id)
    throw new ReplayError('Invalid event metadata', 'invalidMetadata', error.id)
  }
}

/** Only changes to the same content can supersede each other. */
function historyKey(event: Event): string {
  switch (event.type) {
    case 'noteAdded':
    case 'noteEdited': return 'note:' + event.note.id
    case 'noteDeleted': return 'note:' + event.noteId
    case 'deckChanged': return 'deck:' + event.deck.id
    case 'deckDeleted': return 'deck:' + event.deckId
    case 'noteLinked':
    case 'noteLinkDeclined':
    case 'noteUnlinked': return 'link:' + event.noteId
    default: return 'event:' + event.id
  }
}

/** A read-only projection. Legacy timestamps cannot establish ancestry. */
export function eventChange(event: Event) {
  return {
    id: event.id, timestamp: event.timestamp, history: historyKey(event),
    parentIds: event.schemaVersion === 1 ? null : event.parentIds,
    reportedAt: event.type === 'cardReviewed' ? event.review.timestamp
      : event.schemaVersion === 2 ? event.reportedAt : undefined,
  }
}

/** The visible snapshot follows replay order even after restoring out of append order. */
export function visibleLinkParent(log: readonly Event[], noteId: string): string[] {
  const key = 'link:' + noteId
  let last: Event | undefined
  for (const event of log) {
    if (historyKey(event) !== key) continue
    if (!last || event.timestamp > last.timestamp || (event.timestamp === last.timestamp && event.id > last.id)) last = event
  }
  return last ? [last.id] : []
}

/**
 * Every latest change with the visible contents, in replay order. Devices can make the same edit
 * independently, and a change that follows only one of them would still compete with the others.
 * Latest changes with different contents are left out, because the person has not seen them.
 */
export function visibleNoteParents(log: readonly Event[], noteId: string): string[] {
  const changes = normalizeLog(applySeparations(log).filter(event => historyKey(event) === 'note:' + noteId))
  const contents = (event: Event | undefined) => canonical(event && 'note' in event ? event.note : null)
  const visible = contents(changes[changes.length - 1])
  const heads = new Set(orderedHistoryHeads(changes.map(eventChange)).map(head => head.id))
  return changes.filter(event => heads.has(event.id) && contents(event) === visible).map(event => event.id)
}

/** Every latest change to a deck, in replay order. Replay combines them all into what the person sees. */
export function visibleDeckParents(log: readonly Event[], deckId: string): string[] {
  const changes = normalizeLog(applySeparations(log).filter(event => historyKey(event) === 'deck:' + deckId))
  return orderedHistoryHeads(changes.map(eventChange)).map(head => head.id)
}

/**
 * Place a review after everything it depends on: its note, its card and the card's
 * earlier reviews. Events for other cards have no effect. `now` stays the review's own time.
 */
export function reviewOrderingTime(log: readonly Event[], card: CardRecord, now: string): string {
  return orderingTime(now, log.filter(event =>
    (event.type === 'noteAdded' && event.note.id === card.noteId)
    || (event.type === 'cardAdded' && event.card.id === card.id)
    || (event.type === 'cardReviewed' && event.review.cardId === card.id)))
}

function validateEvent(event: Event): void {
  if (event.schemaVersion === 2) {
    const { parentIds } = event
    const reported = event.type === 'cardReviewed' ? event.review.timestamp : event.reportedAt
    const needsParent = ['noteEdited', 'noteDeleted', 'deckDeleted'].includes(event.type)
    const independent = ['noteAdded', 'cardAdded', 'formChoiceChanged', 'cardReviewed', 'reviewUndone', 'deckSeparated'].includes(event.type)
    if (!Array.isArray(parentIds) || (needsParent && !parentIds.length) || (independent && parentIds.length)
      || (event.type === 'cardReviewed' && 'reportedAt' in event)
      || !reported || !validTime(reported) || reported > event.timestamp) {
      throw new ReplayError('Invalid event metadata', 'invalidMetadata', event.id)
    }
  } else if (event.schemaVersion !== 1 || 'parentIds' in event || 'reportedAt' in event) {
    throw new ReplayError('Invalid event metadata', 'invalidMetadata', event.id)
  }
  if (event.type === 'cardReviewed' && event.review.schemaVersion !== 1) {
    throw new ReplayError('Invalid review version', 'invalidMetadata', event.id)
  }
  // Structural typing allows a derived card to be passed as a card record.
  if ((event.type === 'cardAdded' && 'schedulingState' in event.card)
    || (event.type === 'cardReviewed' && ('stateBefore' in event.review || 'stateAfter' in event.review))) {
    throw new ReplayError('Scheduling state cannot be stored in events', 'invalidMetadata', event.id)
  }
}

/**
 * Rebuild state without modifying the log. Events are ordered by UTC timestamp
 * then event ID; identical IDs must have identical contents or replay fails.
 * References are checked in that order. Reviews are then applied by their actual
 * review time, which a clock moved back can put in a different order.
 * Undo targets a review event ID, regardless of where the undo appears in the
 * input. Replay initializes each card at its cardAdded timestamp.
 * Invalid references fail rather than silently discarding user data.
 * A deletion hides its note and cards until an edit cites it, and another device's
 * later changes to them are kept. `appended` names new events from this device,
 * which must not use a note that stays deleted.
 * A deleted deck stays while it holds notes, because another device can still be using it.
 * Producers must ensure dependencies sort before their dependants, including
 * events created in the same millisecond; IDs are only a tie-breaker, not a
 * causal clock. Cross-device clock skew can therefore require conflict handling.
 */
export function reduceEvents(log: readonly Event[], scheduler: Scheduler, options?: { rejectReusedCardIds?: boolean, appended?: readonly Event[] }): DerivedState {
  const events = applySeparations(normalizeEvents(log))
  const unique = new Map(events.map(event => [event.id, event]))
  const undone = new Set<string>()
  for (const event of events) {
    if (event.type === 'reviewUndone') {
      const target = unique.get(event.reviewEventId)
      if (target?.type !== 'cardReviewed') throw new ReplayError('Undo references unknown review event', 'undoUnknownReview', event.id)
      if (event.schemaVersion === 2 && target.timestamp >= event.timestamp) {
        throw new ReplayError('Undo must follow the review', 'invalidAncestry', event.id)
      }
      undone.add(event.reviewEventId)
    }
  }

  const links = new Map<string, LinkEvent>()
  const notes = new Map<string, Note>()
  /** By note, the deletions that no later change cites. Those notes and their cards stay in the maps. */
  const deletions = new Map<string, Set<string>>()
  const isDeleted = (noteId: string) => !!deletions.get(noteId)?.size
  function settleDeletions(noteId: string, event: Event) {
    if (event.schemaVersion === 2) for (const id of event.parentIds) deletions.get(noteId)?.delete(id)
  }
  const appended = new Set(options?.appended?.map(event => event.id))
  const late: { readonly noteId: string, readonly error: ReplayError }[] = []
  function checkDeleted(noteId: string, error: () => ReplayError) {
    if (appended.size && isDeleted(noteId)) {
      const rejection = error()
      if (appended.has(rejection.eventId)) late.push({ noteId, error: rejection })
    }
  }
  const createdIds = options?.rejectReusedCardIds ? new Set<string>() : undefined
  const cards = new Map<string, Card>()
  const questions = new Set<string>()
  const used = new Set<string>()
  /** Every deck created so far, including deleted ones. */
  const decks = new Map<string, Deck>()
  const deckOf = (note: Note) => decks.get(note.deckId)!
  const active: { readonly id: string, readonly review: Review, readonly card: Card }[] = []
  for (const event of events) {
    switch (event.type) {
      case 'noteAdded':
      case 'noteEdited': {
        const note = event.note
        if (event.type === 'noteAdded' && isDeleted(note.id)) {
          // Older histories can reuse the ID of a deleted note. Nothing carries over.
          deletions.delete(note.id)
          links.delete(note.id)
          notes.delete(note.id)
          for (const [id, card] of cards) if (card.noteId === note.id) cards.delete(id)
        }
        const current = notes.get(note.id)
        if (event.type === 'noteEdited') {
          const error = () => new ReplayError('Note does not exist', 'editMissingNote', event.id)
          if (!current) throw error()
          checkDeleted(note.id, error)
          settleDeletions(note.id, event)
        }
        if (event.type === 'noteAdded' && current) throw new ReplayError('Note already exists', 'noteExists', event.id)
        if (note.schemaVersion !== 2 || !note.targetText?.trim() || !note.meaning?.trim() || 'languageCode' in note) {
          throw new ReplayError('Invalid note', 'invalidMetadata', event.id)
        }
        if (!decks.has(note.deckId) || (current && !samePair(deckOf(current), decks.get(note.deckId)!))) {
          throw new ReplayError('Invalid note deck', 'invalidDeck', event.id)
        }
        if ('grammar' in note && !validGrammar(note.grammar, decks.get(note.deckId)!.targetLanguageCode)) {
          throw new ReplayError('Invalid note grammar', 'invalidMetadata', event.id)
        }
        if (current && links.get(note.id)?.type !== 'noteLinked' &&
          (current.targetText !== note.targetText || !sameGrammar(current.grammar, note.grammar))) links.delete(note.id)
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
          || !validLexemeId(event.lexemeId) || !event.lexemeId.startsWith(deckOf(note).targetLanguageCode + ':')
        ))) throw new ReplayError('Invalid note link', 'invalidMetadata', event.id)
        checkDeleted(note.id, () => new ReplayError('Invalid note link', 'invalidMetadata', event.id))
        links.set(event.noteId, structuredClone(event))
        break
      }
      case 'noteDeleted': {
        const error = () => new ReplayError('Note does not exist', 'deleteMissingNote', event.id)
        if (!notes.has(event.noteId)) throw error()
        checkDeleted(event.noteId, error)
        settleDeletions(event.noteId, event)
        const pending = deletions.get(event.noteId)
        if (pending) pending.add(event.id)
        else deletions.set(event.noteId, new Set([event.id]))
        break
      }
      case 'filterSaved':
      case 'filterDeleted':
        if (event.schemaVersion !== 2 || event.parentIds.length || !validFilter(event.filter)) {
          throw new ReplayError('Invalid saved filter', 'invalidMetadata', event.id)
        }
        break
      case 'formChoiceChanged': {
        const card = cards.get(event.cardId)
        if (!card?.form || event.schemaVersion !== 2 || typeof event.requested !== 'boolean') {
          throw new ReplayError('Invalid generated card choice', 'invalidMetadata', event.id)
        }
        checkDeleted(card.noteId, () => new ReplayError('Invalid generated card choice', 'invalidMetadata', event.id))
        card.requested = event.requested
        break
      }
      case 'cardAdded': {
        if (createdIds?.has(event.card.id)) throw new ReplayError('Card ID already used', 'reusedCardId', event.id)
        createdIds?.add(event.card.id)
        const { noteId, type, form } = event.card
        const error = () => new ReplayError('Invalid card addition', 'invalidCardAddition', event.id)
        const holder = cards.get(event.card.id)
        if (event.card.schemaVersion !== 2 || 'deckId' in event.card || (holder && !isDeleted(holder.noteId)) || !notes.has(noteId)) throw error()
        checkDeleted(noteId, error)
        // Older histories can reuse the card ID of a deleted note.
        cards.delete(event.card.id)
        if (!validFormCard(event.card) || 'requested' in event.card) throw new ReplayError('Invalid generated question', 'invalidCardAddition', event.id)
        if (form) {
          const key = JSON.stringify([noteId, type, form.lexemeId, form.features])
          const language = deckOf(notes.get(noteId)!).targetLanguageCode
          if (!form.lexemeId.startsWith(language + ':') || questions.has(key)) {
            throw new ReplayError('Duplicate or mismatched generated question', 'invalidCardAddition', event.id)
          }
          questions.add(key)
        }
        cards.set(event.card.id, { ...event.card, ...(form && { requested: true }), schedulingState: scheduler.initialState(event.timestamp) })
        break
      }
      case 'cardReviewed': {
        const card = cards.get(event.review.cardId)
        const error = () => new ReplayError('Invalid card review', 'reviewMissingCard', event.id)
        if (!card) throw error()
        checkDeleted(card.noteId, error)
        if (event.schemaVersion === 1 && event.review.timestamp !== event.timestamp) throw new ReplayError('Invalid card review', 'reviewTimeMismatch', event.id)
        if (!undone.has(event.id)) active.push({ id: event.id, review: event.review, card })
        break
      }
      case 'reviewUndone':
        break
      case 'deckDeleted':
        if (!decks.has(event.deckId)) throw new ReplayError('Missing deck', 'deleteMissingDeck', event.id)
        break
      case 'deckSeparated':
        if (event.schemaVersion !== 2 || !event.newDeckId || event.newDeckId === event.deckId) {
          throw new ReplayError('Invalid deck separation', 'invalidMetadata', event.id)
        }
        break
      case 'deckChanged': {
        const deck = event.deck
        if ('description' in deck && !validDeckDescription(deck.description)) {
          throw new ReplayError('Invalid deck description', 'invalidDeck', event.id)
        }
        if (!deck.id || deck.schemaVersion !== 2 || !validPair(deck) || 'languageCode' in deck || ('cardTypes' in deck && !validDefaultCardTypes(deck.cardTypes))) {
          throw new ReplayError('Invalid deck languages', 'invalidDeck', event.id)
        }
        const previous = decks.get(deck.id)
        if (previous && used.has(deck.id) && !samePair(previous, deck)) {
          const key = previous.targetLanguageCode === deck.targetLanguageCode ? 'baseLanguageCode' : 'targetLanguageCode'
          throw new ReplayError('Deck languages are fixed', 'deckLanguageChange', event.id, { from: previous[key], to: deck[key] })
        }
        decks.set(deck.id, deck)
        break
      }
      default:
        throw new ReplayError('Unknown event type', 'unknownType', (event as Event).id)
    }
  }
  // A note can be restored after the position of a change, if this device's clock is behind.
  const rejected = late.find(({ noteId }) => isDeleted(noteId))
  if (rejected) throw rejected.error
  active.sort((a, b) => a.review.timestamp < b.review.timestamp ? -1 : a.review.timestamp > b.review.timestamp ? 1 : a.id < b.id ? -1 : 1)
  const reviews = active.map(({ id, review, card }) => {
    try {
      card.schedulingState = scheduler.review(card.schedulingState, review.grade, review.timestamp)
    } catch (error) {
      const reason = error instanceof Error ? `: ${error.message}` : ''
      throw new ReplayError(`Scheduler rejected review${reason}`, 'reviewRejected', id, undefined, error)
    }
    return structuredClone(review)
  })
  for (const noteId of deletions.keys()) if (isDeleted(noteId)) {
    notes.delete(noteId)
    links.delete(noteId)
  }
  const populated = new Set([...notes.values()].map(note => note.deckId))
  const live = [...deckRecords(events)].flatMap(([id, { deck, deletions }]) => !deletions.size || populated.has(id) ? [deck] : [])
  return { links, notes: [...notes.values()], cards: [...cards.values()].filter(card => notes.has(card.noteId)), decks: numberNames(live), reviews }
}