import type { Event } from '../events'
import type { Card, JsonValue, Note } from '../model'

/** JSON-compatible user settings; their concrete fields are defined by consumers. */
export type Settings = { readonly [key: string]: JsonValue }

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
  /** Return events in append order, including events later undone. */
  readEvents(): Promise<readonly Event[]>
  readNotes(): Promise<readonly Note[]>
  readCards(): Promise<readonly Card[]>
  /** Return empty settings until explicitly saved. */
  readSettings(): Promise<Settings>
  /** Replace the complete settings object. */
  writeSettings(settings: Settings): Promise<void>
}