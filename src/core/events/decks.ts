import { canonical, normalizeLog } from '../log'
import { deckNameKey, languageName, samePair, type Deck } from '../model'
import { normalise } from '../selection/saved'
import type { Event } from './index'

type SeparationEvent = Extract<Event, { type: 'deckSeparated' }>
type DeckEvent = Extract<Event, { type: 'deckChanged' | 'deckDeleted' }>

/** The decks an event names directly. */
export function deckIdsOf(event: Event): readonly string[] {
  switch (event.type) {
    case 'deckChanged': return [event.deck.id]
    case 'deckDeleted': return [event.deckId]
    case 'noteAdded':
    case 'noteEdited': return [event.note.deckId]
    case 'filterSaved':
    case 'filterDeleted': return event.filter.practice.decks
    default: return []
  }
}

/**
 * Read each separated event as if its deck had always had its own ID. Keeps the order, and returns
 * the same array if nothing was separated. Every reader of deck IDs in raw events needs this.
 */
export function applySeparations(log: readonly Event[]): readonly Event[] {
  const separations = new Map<string, Map<string, string>>()
  for (const event of log) {
    if (event.type !== 'deckSeparated') continue
    const ids = separations.get(event.eventId) ?? new Map<string, string>()
    const other = ids.get(event.deckId)
    if (other === undefined || event.newDeckId < other) ids.set(event.deckId, event.newDeckId)
    separations.set(event.eventId, ids)
  }
  if (!separations.size) return log
  return log.map(event => {
    const ids = separations.get(event.id)
    return ids ? moveEvent(event, id => ids.get(id) ?? id) : event
  })
}

function moveEvent(event: Event, moved: (deckId: string) => string): Event {
  switch (event.type) {
    case 'deckChanged': {
      const id = moved(event.deck.id)
      if (id === event.deck.id) return event
      // Earlier versions of the app chose the name Default. Any other name is the person's own.
      const name = deckNameKey(event.deck.name) === 'default' ? languageName(event.deck.targetLanguageCode) : undefined
      return { ...event, deck: { ...event.deck, id, name: name ?? event.deck.name } }
    }
    case 'deckDeleted': return { ...event, deckId: moved(event.deckId) }
    case 'noteAdded':
    case 'noteEdited': return { ...event, note: { ...event.note, deckId: moved(event.note.deckId) } }
    case 'filterSaved':
    case 'filterDeleted': {
      const { practice } = event.filter
      return { ...event, filter: { ...event.filter, practice: normalise({ ...practice, decks: practice.decks.map(moved) }) } }
    }
    default: return event
  }
}

/** One log's use of a deck ID for one pair of languages. */
interface Claim {
  readonly deck: Deck
  /** Its first event with these languages. */
  readonly created: Event
  readonly events: readonly Event[]
}

/**
 * The events to add so that decks sharing an ID with different languages become separate decks.
 * Only the separate logs show which notes belong to which deck, so this has to be recorded when they combine.
 * The result depends only on the events, so devices that combine independently record the same.
 * Each log must replay on its own.
 */
export function separateDecks(logs: readonly (readonly Event[])[]): SeparationEvent[] {
  const claims = new Map<string, Claim[]>()
  for (const log of logs) {
    const events = applySeparations(normalizeLog(log))
    const changes = new Map<string, Extract<Event, { type: 'deckChanged' }>[]>()
    for (const event of events) if (event.type === 'deckChanged') {
      const held = changes.get(event.deck.id)
      if (held) held.push(event)
      else changes.set(event.deck.id, [event])
    }
    for (const [id, held] of changes) {
      const { deck } = held[held.length - 1]!
      const claim = { deck, created: held.find(event => samePair(event.deck, deck))!, events }
      claims.set(id, [...claims.get(id) ?? [], claim])
    }
  }

  const recorded = new Set(logs.flat().map(event => event.id))
  const separations = new Map<string, SeparationEvent>()
  for (const [deckId, competing] of claims) {
    if (competing.every(({ deck }) => samePair(deck, competing[0]!.deck))) continue
    const ordered = [...competing].sort(({ created: a }, { created: b }) =>
      a.timestamp === b.timestamp ? (a.id < b.id ? -1 : 1) : a.timestamp < b.timestamp ? -1 : 1)
    const keeper = ordered[0]!.deck
    const settled = new Set<string>()
    for (const { deck, events } of ordered) for (const event of events) {
      if (settled.has(event.id) || !deckIdsOf(event).includes(deckId)) continue
      settled.add(event.id)
      if (samePair(deck, keeper)) continue
      const newDeckId = `${deckId}-${deck.targetLanguageCode}-${deck.baseLanguageCode}`
      const id = `separated:${newDeckId}:${event.id}`
      if (recorded.has(id)) continue
      separations.set(id, {
        id, schemaVersion: 2, type: 'deckSeparated', timestamp: event.timestamp, reportedAt: event.timestamp,
        parentIds: [], eventId: event.id, deckId, newDeckId,
      })
    }
  }
  return normalizeLog([...separations.values()])
}

/** What the history of one deck says, whether or not the deck is still in use. */
export interface DeckRecord {
  /** With the name as it was entered, which another deck can share. */
  readonly deck: Deck
  /** Deletions that no later change cites. */
  readonly deletions: ReadonlySet<string>
}

/**
 * Combine the changes to each deck, in order of creation. `events` must be in replay order with separations applied.
 * Each change counts only for the details it altered, so independent changes to different details all apply.
 */
export function deckRecords(events: readonly Event[]): Map<string, DeckRecord> {
  const histories = new Map<string, DeckEvent[]>()
  for (const event of events) {
    if (event.type !== 'deckChanged' && event.type !== 'deckDeleted') continue
    const id = event.type === 'deckChanged' ? event.deck.id : event.deckId
    const history = histories.get(id)
    if (history) history.push(event)
    else histories.set(id, [event])
  }
  const records = new Map<string, DeckRecord>()
  for (const [id, history] of histories) {
    const deck = combineChanges(history)
    if (!deck) continue
    const cited = new Set(history.flatMap(parentsOf))
    const deletions = new Set(history.flatMap(event => event.type === 'deckDeleted' && !cited.has(event.id) ? [event.id] : []))
    records.set(id, { deck, deletions })
  }
  return records
}

const details = ['name', 'description', 'cardTypes'] as const
type Details = Pick<Deck, typeof details[number]>

function parentsOf(event: Event): readonly string[] {
  return event.schemaVersion === 2 ? event.parentIds : []
}

function combineChanges(history: readonly DeckEvent[]): Deck | undefined {
  const byId = new Map(history.map(event => [event.id, event]))
  /** What each change altered, compared with the deck its author saw. */
  const altered = new Map<string, Partial<Details>>()
  const heads = new Set<string>()
  let current: Deck | undefined
  for (const [i, event] of history.entries()) {
    const parents = parentsOf(event)
    if (event.type === 'deckChanged' && parents.length) {
      const sawAll = [...heads].every(id => parents.includes(id))
      const seen = sawAll ? current : assemble(ancestors(event, byId, history), altered)
      altered.set(event.id, Object.fromEntries(details.flatMap(key =>
        canonical(event.deck[key]) === canonical(seen?.[key]) ? [] : [[key, event.deck[key]]])))
    }
    for (const id of parents) heads.delete(id)
    heads.add(event.id)
    current = assemble(history.slice(0, i + 1), altered)
  }
  return current
}

/**
 * A change without parents is a creation, or has unknown ancestry. Use the last of them as
 * the starting point, because a creation on another device must not undo a deliberate change.
 */
function assemble(changes: readonly DeckEvent[], altered: ReadonlyMap<string, Partial<Details>>): Deck | undefined {
  const snapshots = changes.flatMap(event => event.type === 'deckChanged' ? [event] : [])
  const last = snapshots[snapshots.length - 1]
  if (!last) return
  const start = [...snapshots].reverse().find(event => !altered.has(event.id)) ?? snapshots[0]!
  const { targetLanguageCode, baseLanguageCode } = last.deck
  const deck: Deck = Object.assign({ ...start.deck, targetLanguageCode, baseLanguageCode }, ...snapshots.map(event => altered.get(event.id)))
  for (const key of ['description', 'cardTypes'] as const) if (deck[key] === undefined) delete deck[key]
  return structuredClone(deck)
}

function ancestors(event: Event, byId: ReadonlyMap<string, DeckEvent>, history: readonly DeckEvent[]): DeckEvent[] {
  const found = new Set<string>()
  const pending = [...parentsOf(event)]
  for (let id = pending.pop(); id !== undefined; id = pending.pop()) {
    if (found.has(id)) continue
    found.add(id)
    pending.push(...parentsOf(byId.get(id)!))
  }
  return history.filter(item => found.has(item.id))
}

/** Number every deck but the first of each name. `decks` must be in order of creation. */
export function numberNames(decks: readonly Deck[]): Deck[] {
  const entered = new Set(decks.map(deck => deckNameKey(deck.name)))
  const used = new Set<string>()
  return decks.map(deck => {
    const key = deckNameKey(deck.name)
    if (!used.has(key)) {
      used.add(key)
      return deck
    }
    let number = 2
    let name: string
    do name = `${deck.name.trim()} ${number++}`
    while (entered.has(deckNameKey(name)) || used.has(deckNameKey(name)))
    used.add(deckNameKey(name))
    return { ...deck, name }
  })
}
