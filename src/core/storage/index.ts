import { normalizeLog, orderingTime } from '../log'
import type { LexiconStore, LexiconCheck, SavedLexeme } from '../ports/LexiconStore'
import { reduceEvents, visibleDeckParents, visibleNoteParents } from '../events'
import { applySeparations, deckRecords } from '../events/decks'
import type { Event, LinkEvent } from '../events'
import { deckNameKey, samePair, validPair, validDefaultCardTypes } from '../model'
import type { Card, Deck, DefaultCardType, JsonValue, LanguagePair, Note } from '../model'
import type { Scheduler } from '../scheduler'
import type { RestoreExpectation, RestoreSource } from '../restore'

export interface ImportLexiconData {
  saved: Map<string, SavedLexeme>
  checks: Map<string, LexiconCheck>
}

/** JSON-compatible user settings; their concrete fields are defined by consumers. */
export type Settings = { readonly [key: string]: JsonValue }

/** The backup envelope preserves these records without interpreting their payloads. */
export interface SettingsHistoryRecord {
  readonly id: string
  readonly timestamp: string
  readonly kind: 'entry' | 'decision'
  readonly data: JsonValue
}

export interface SettingsHistory {
  readonly version: 1
  readonly records: readonly SettingsHistoryRecord[]
}

export type SettingUpdate =
  | { key: `cardVisibility:${string}`, value: string }
  | { key: 'studySession', value: JsonValue, expected?: JsonValue | undefined }
  | { key: 'preferences', value: JsonValue, expected: JsonValue | undefined }

export function updatedSettings(current: Settings, update: SettingUpdate): Settings | undefined {
  // A stale session burying a card must never shorten a suspension.
  if (current[update.key] === 'suspended' && update.key.startsWith('cardVisibility:') && update.value !== 'active') return undefined
  // An explicit undefined expects an absent setting. Study omits the check.
  if ('expected' in update && canonical(current[update.key]) !== canonical(update.expected)) return undefined
  return { ...current, [update.key]: update.value }
}

/** A separate record of a reset, not a word event or part of a backup. */
export interface SettingsRecoveryEntry {
  readonly id: string
  readonly timestamp: string
  readonly reason: 'invalid-study-session-settings'
  readonly original: JsonValue
  readonly replacement: JsonValue
}

/** The note is missing or no longer matches the expected snapshot. */
export class StaleNoteError extends Error {
  constructor() {
    super('Note is missing or has changed')
    this.name = 'StaleNoteError'
  }
}

export function sameNote(current: Note, expected: Note) {
  return canonical(current) === canonical(expected)
}

function canonical(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonical).join(',')}]`
  if (value !== null && typeof value === 'object') {
    const object = value as Record<string, unknown>
    return `{${Object.keys(object).sort().map(key => `${JSON.stringify(key)}:${canonical(object[key])}`).join(',')}}`
  }
  return JSON.stringify(value) ?? 'undefined'
}

/** Called under exclusive access to both settings and the recovery log. */
export function prepareSettingsRecovery(settings: Settings, log: readonly SettingsRecoveryEntry[], expected: JsonValue, replacement: JsonValue, id: string, timestamp: string): SettingsRecoveryEntry | undefined {
  if (!Object.prototype.hasOwnProperty.call(settings, 'studySession') || canonical(settings.studySession) !== canonical(expected)) return undefined
  if (!id || log.some(entry => entry.id === id)) throw new Error('Invalid or duplicate recovery ID')
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(timestamp) || !Number.isFinite(Date.parse(timestamp)) || new Date(timestamp).toISOString() !== timestamp) throw new Error('Invalid current timestamp')
  return { id, timestamp, reason: 'invalid-study-session-settings', original: settings.studySession!, replacement }
}

function prepareNoteChange(log: readonly Event[], expected: Note, eventId: string, now: string, scheduler: Scheduler, destination?: string) {
  const { notes, decks } = reduceEvents(log, scheduler)
  const current = notes.find(note => note.id === expected.id)
  if (!current || !sameNote(current, expected)) throw new StaleNoteError()
  if (destination && destination !== current.deckId) {
    const source = decks.find(deck => deck.id === current.deckId)!
    const target = decks.find(deck => deck.id === destination)
    if (!target || !samePair(source, target)) throw new StaleDeckError()
  }
  return {
    id: eventId, schemaVersion: 2 as const, timestamp: nextTimestamp(log, eventId, now),
    reportedAt: now, parentIds: visibleNoteParents(log, expected.id),
  }
}

export function nextTimestamp(log: readonly Event[], eventId: string, now: string): string {
  if (!eventId || log.some(event => event.id === eventId)) throw new Error('Invalid or duplicate event ID')
  // These writers retain their existing whole-log ordering constraint.
  const latest = log.reduce<Event | undefined>((max, event) =>
    !max || event.timestamp > max.timestamp ? event : max, undefined)
  return orderingTime(now, latest ? [latest] : [])
}

export type DeckCommand =
  | { kind: 'create', deck: Deck }
  | { kind: 'rename', expected: Deck, name: string, description?: string }
  | { kind: 'delete', expected: Deck }
  | { kind: 'defaults', expected: Deck, cardTypes: DefaultCardType[] }

export class StaleDeckError extends Error {}

export function deckNameTaken(decks: readonly Deck[], name: string, except?: string) {
  const key = deckNameKey(name)
  return decks.some(deck => deck.id !== except && deckNameKey(deck.name) === key)
}

function storedDecks(log: readonly Event[]) {
  return deckRecords(applySeparations(normalizeLog(log)))
}

/** Recheck the visible snapshot and constraints inside the append transaction. */
export function prepareDeckChange(log: readonly Event[], command: DeckCommand, id: string, now: string, scheduler: Scheduler): Event {
  const { decks, notes } = reduceEvents(log, scheduler)
  const original = command.kind === 'create' ? command.deck : command.expected
  const base = {
    id, schemaVersion: 2 as const, timestamp: nextTimestamp(log, id, now),
    reportedAt: now, parentIds: visibleDeckParents(log, original.id),
  }
  const current = decks.find(deck => deck.id === original.id)
  // A number that replay added to the name is never saved as if the person had chosen it.
  const stored = storedDecks(log).get(original.id)?.deck
  if (command.kind === 'create') {
    if (!original.id || 'languageCode' in original || original.schemaVersion !== 2 || !validPair(original) || ('cardTypes' in original && !validDefaultCardTypes(original.cardTypes))) throw new Error('Invalid deck')
    if (stored) throw new StaleDeckError()
  } else if (!current || !stored || canonical(current) !== canonical(original)) {
    throw new StaleDeckError()
  }
  if (command.kind === 'defaults') {
    if (!validDefaultCardTypes(command.cardTypes)) throw new Error('Invalid card defaults')
    return { ...base, type: 'deckChanged', deck: { ...stored!, cardTypes: [...command.cardTypes] } }
  }
  if (command.kind === 'delete') {
    if (notes.some(note => note.deckId === original.id)) throw new StaleDeckError()
    return { ...base, type: 'deckDeleted', deckId: original.id }
  }
  const name = (command.kind === 'create' ? original.name : command.name).trim()
  const description = (command.kind === 'rename' ? command.description ?? original.description : original.description)?.trim() || undefined
  if (!name || (name === current?.name && description === current.description) || deckNameTaken(decks, name, current?.id)) throw new StaleDeckError()
  const deck = stored ? { ...stored, name: name === current?.name ? stored.name : name } : { ...original, name }
  if (description) deck.description = description
  else delete deck.description
  return { ...base, type: 'deckChanged', deck }
}

/** Prepare and validate an edit against a log held exclusively by the adapter. */
export function prepareNoteEdit(log: readonly Event[], expected: Note, edited: Note, eventId: string, now: string, scheduler: Scheduler): Event {
  if (expected.id !== edited.id) throw new Error('Note IDs must match')
  const base = prepareNoteChange(log, expected, eventId, now, scheduler, edited.deckId)
  const event: Event = { ...base, type: 'noteEdited', note: edited }
  reduceEvents([...log, event], scheduler)
  return event
}

export type NoteCardChoice = { type: DefaultCardType, cards: readonly { id: string, visibility: unknown }[], enabled: boolean, newCardId?: string, eventId?: string }

/** Prepare all changes before either the log or settings are modified. */
export function prepareNoteCardEdit(log: readonly Event[], settings: Settings, expected: Note, edited: Note, eventId: string, now: string, choices: readonly NoteCardChoice[], scheduler: Scheduler) {
  const { cards } = reduceEvents(log, scheduler)
  let pending: Event[] = []
  const next = { ...settings }
  for (const choice of choices) {
    const current = cards.filter(card => card.noteId === expected.id && card.type === choice.type)
      .map(card => ({ id: card.id, visibility: settings[`cardVisibility:${card.id}`] })).sort((a, b) => a.id.localeCompare(b.id))
    if (canonical(current) !== canonical([...choice.cards].sort((a, b) => a.id.localeCompare(b.id)))) throw new StaleNoteError()
    if (choice.enabled && !current.length) {
      if (!choice.newCardId || !choice.eventId) throw new Error('Missing card identity')
      const timestamp = nextTimestamp([...log, ...pending], choice.eventId, now)
      pending.push({ id: choice.eventId, schemaVersion: 2, timestamp, reportedAt: now, parentIds: [], type: 'cardAdded', card: { id: choice.newCardId, schemaVersion: 2, noteId: expected.id, type: choice.type } })
    }
    for (const card of current) {
      if (choice.enabled && card.visibility === 'suspended') next[`cardVisibility:${card.id}`] = 'active'
      else if (!choice.enabled && card.visibility !== 'suspended') next[`cardVisibility:${card.id}`] = 'suspended'
    }
  }
  const noteEvent = prepareNoteEdit(log, expected, edited, eventId, now, scheduler)
  // Give each appended event a distinct ordering time, irrespective of generated IDs.
  pending = pending.map(event => ({ ...event, timestamp: nextTimestamp([...log, noteEvent], event.id, event.timestamp) }))
  reduceEvents([...log, noteEvent, ...pending], scheduler)
  return { events: [noteEvent, ...pending], settings: next }
}

/** Prepare and validate a deletion against a log held exclusively by the adapter. */
export function prepareNoteDeletion(log: readonly Event[], expected: Note, eventId: string, now: string, scheduler: Scheduler): Event {
  const base = prepareNoteChange(log, expected, eventId, now, scheduler)
  const event: Event = { ...base, type: 'noteDeleted', noteId: expected.id }
  reduceEvents([...log, event], scheduler)
  return event
}

/**
 * Storage for the append-only event log and separate user settings.
 * Notes and cards are projections of the log, not independently writable data.
 * All operations are asynchronous so persistent adapters can implement them.
 * Returned values and arguments must not share mutable state with storage.
 */
export type StudyWrite = (events: Event[], copies: SavedLexeme[], settings: Settings) => Event[]

export interface Storage {
  /** Recompute against locked inputs and append the entire result or nothing. */
  appendStudyChanges(prepare: StudyWrite, filtersOnly?: boolean): Promise<void>
  readonly lexiconStore?: Pick<LexiconStore, 'savedLexemes'>
  /** Append an event atomically; reject invalid logs without changing storage. */
  appendEvent(event: Event): Promise<void>
  /** Append atomically. Capture supplies its expected pair and the deck as the
   * first event, which is omitted when the destination is an existing deck. */
  appendEvents(events: readonly Event[], capturePair?: CapturePair, lexicon?: ImportLexiconData): Promise<void>
  appendDeckChange(command: DeckCommand, eventId: string, now: string): Promise<void>
  /** Atomically append an edit if the complete current note matches expected. */
  appendNoteEdit(expected: Note, edited: Note, eventId: string, now: string): Promise<void>
  appendNoteCardEdit(expected: Note, edited: Note, eventId: string, now: string, choices: readonly NoteCardChoice[]): Promise<void>
  /** Atomically append a deletion if the complete current note matches expected. */
  appendNoteDeletion(expected: Note, eventId: string, now: string): Promise<void>
  /**
   * Atomically add the backup's missing events and setting keys. Re-plans against
   * the stored data and throws StaleRestoreError, writing nothing, when the result
   * differs from `expected` or the combination is no longer valid.
   */
  restoreBackup(backup: RestoreSource, expected: RestoreExpectation): Promise<void>
  /** Return events in append order, including events later undone. */
  readEvents(): Promise<readonly Event[]>
  /** Return coherent content, language and card projections from one replay. */
  readLibrary(): Promise<{ reviews: ReturnType<typeof reduceEvents>['reviews'], links: ReadonlyMap<string, LinkEvent>, notes: readonly Note[], decks: readonly Deck[], cards: readonly Card[] }>
  readNotes(): Promise<readonly Note[]>
  readCards(): Promise<readonly Card[]>
  /** Return empty settings until explicitly saved. */
  readSettings(): Promise<Settings>
  readSettingsSnapshot?(): Promise<{ settings: Settings, settingsHistory: SettingsHistory }>
  readSettingsHistory(): Promise<SettingsHistory>
  /** Atomically update settings. False means an expected value is stale. */
  updateSetting(update: SettingUpdate): Promise<boolean>
  /** Replace the complete settings object. */
  writeSettings(settings: Settings): Promise<void>
  /**
   * Atomically compare the current studySession by JSON value (object key order
   * ignored), append a recovery entry, and replace only that setting. Return
   * false without writing if missing or changed; reject duplicate/empty IDs or
   * storage failures without writing. Caller supplies the timestamp and defaults.
   * This operation does not validate whether the values are actually invalid or defaults.
   */
  recoverStudySessionSettings(expected: JsonValue, replacement: JsonValue, id: string, timestamp: string): Promise<boolean>
  /** Read the append-only recovery log in append order; excluded from backup/restore. */
  readSettingsRecoveryLog(): Promise<readonly SettingsRecoveryEntry[]>
}

/** An isolated storage instance that can remove all of its data. */
export interface PurgeableStorage extends Storage {
  purge(): Promise<void>
}

export type CapturePair = LanguagePair & { destination: 'existing' | 'new', checkDefaults?: boolean }

export class DeckConflict extends Error {
  constructor(readonly deck: Deck) {
    super('Languages must match the selected deck')
  }
}

/** Recheck the capture snapshot under the adapter's exclusive write lock. */
export function prepareAppend(log: readonly Event[], batch: readonly Event[], scheduler: Scheduler, pair?: CapturePair) {
  let pending = batch
  if (pair) {
    const creation = batch[0]
    if (creation?.type !== 'deckChanged' || !samePair(creation.deck, pair)) {
      throw new Error('Expected a matching deck')
    }
    if (pair.destination === 'new') {
      const checked = prepareDeckChange(log, { kind: 'create', deck: creation.deck }, creation.id, creation.timestamp, scheduler)
      pending = [{ ...checked, timestamp: creation.timestamp }, ...batch.slice(1)]
    } else {
      const deck = reduceEvents(log, scheduler).decks.find(item => item.id === creation.deck.id)
      if (!deck) throw new StaleDeckError()
      if (!samePair(deck, pair)) throw new DeckConflict(deck)
      if (pair.checkDefaults && canonical(deck.cardTypes ?? ['recognition']) !== canonical(creation.deck.cardTypes ?? ['recognition'])) throw new StaleDeckError()
      pending = batch.slice(1)
    }
    const latest = log.reduce((max, event) => event.timestamp > max ? event.timestamp : max, '')
    if (pending.length && latest >= pending[0]!.timestamp) {
      if (latest === '9999-12-31T23:59:59.999Z') throw new Error('Cannot advance event timestamp')
      const timestamp = new Date(Date.parse(latest) + 1).toISOString()
      pending = pending.map(event => ({ ...event, timestamp }))
    }
  }
  reduceEvents([...log, ...pending], scheduler, { appended: pending })
  // Capture has compared its deck above.
  if (!pair) checkDecksInUse(log, pending, scheduler)
  return pending
}

/** Replay accepts these from another device. Here they mean that a screen was out of date. */
function checkDecksInUse(log: readonly Event[], pending: readonly Event[], scheduler: Scheduler) {
  const changes = pending.filter(event => event.type === 'noteAdded' || event.type === 'noteEdited' || event.type === 'deckChanged' || event.type === 'deckDeleted')
  if (!changes.length) return
  const known = storedDecks(log)
  const { decks, notes } = reduceEvents(log, scheduler)
  for (const event of changes) {
    const id = event.type === 'deckDeleted' ? event.deckId : event.type === 'deckChanged' ? event.deck.id : event.note.deckId
    if (!known.has(id)) continue
    if (!decks.some(deck => deck.id === id) || (event.type === 'deckDeleted' && notes.some(note => note.deckId === id))) throw new StaleDeckError()
  }
}
