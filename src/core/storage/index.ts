import { reduceEvents } from '../events'
import type { Event } from '../events'
import type { Card, JsonValue, Note } from '../model'
import type { Scheduler } from '../scheduler'
import type { RestoreExpectation, RestoreSource } from '../restore'

/** JSON-compatible user settings; their concrete fields are defined by consumers. */
export type Settings = { readonly [key: string]: JsonValue }

/** The note is missing or no longer matches the expected snapshot. */
export class StaleNoteError extends Error {
  constructor() {
    super('Note is missing or has changed')
    this.name = 'StaleNoteError'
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

function prepareNoteChange(log: readonly Event[], expected: Note, eventId: string, now: string, scheduler: Scheduler): string {
  const current = reduceEvents(log, scheduler).notes.find(note => note.id === expected.id)
  if (!current || canonical(current) !== canonical(expected)) throw new StaleNoteError()
  if (!eventId || log.some(event => event.id === eventId)) throw new Error('Invalid or duplicate event ID')
  if (typeof now !== 'string' || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(now) || !Number.isFinite(Date.parse(now)) || new Date(now).toISOString() !== now) throw new Error('Invalid current timestamp')
  const latest = log.reduce((max, event) => event.timestamp > max ? event.timestamp : max, '')
  if (latest >= now && latest === '9999-12-31T23:59:59.999Z') throw new Error('Cannot advance event timestamp')
  return latest >= now ? new Date(Date.parse(latest) + 1).toISOString() : now
}

/** Prepare and validate an edit against a log held exclusively by the adapter. */
export function prepareNoteEdit(log: readonly Event[], expected: Note, edited: Note, eventId: string, now: string, scheduler: Scheduler): Event {
  if (expected.id !== edited.id) throw new Error('Note IDs must match')
  const timestamp = prepareNoteChange(log, expected, eventId, now, scheduler)
  const event: Event = { id: eventId, schemaVersion: 1, timestamp, type: 'noteEdited', note: edited }
  reduceEvents([...log, event], scheduler)
  return event
}

/** Prepare and validate a deletion against a log held exclusively by the adapter. */
export function prepareNoteDeletion(log: readonly Event[], expected: Note, eventId: string, now: string, scheduler: Scheduler): Event {
  const timestamp = prepareNoteChange(log, expected, eventId, now, scheduler)
  const event: Event = { id: eventId, schemaVersion: 1, timestamp, type: 'noteDeleted', noteId: expected.id }
  reduceEvents([...log, event], scheduler)
  return event
}

/**
 * Storage for the append-only event log and separate user settings.
 * Notes and cards are projections of the log, not independently writable data.
 * All operations are asynchronous so persistent adapters can implement them.
 * Returned values and arguments must not share mutable state with storage.
 */
export interface Storage {
  /** Append an event atomically; reject invalid logs without changing storage. */
  appendEvent(event: Event): Promise<void>
  /** Append events in order atomically; reject invalid logs without changing storage. */
  appendEvents(events: readonly Event[]): Promise<void>
  /** Atomically append an edit if the complete current note matches expected. */
  appendNoteEdit(expected: Note, edited: Note, eventId: string, now: string): Promise<void>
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
  readNotes(): Promise<readonly Note[]>
  readCards(): Promise<readonly Card[]>
  /** Return empty settings until explicitly saved. */
  readSettings(): Promise<Settings>
  /** Replace the complete settings object. */
  writeSettings(settings: Settings): Promise<void>
}