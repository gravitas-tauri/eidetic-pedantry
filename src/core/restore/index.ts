import { samePair } from '../model'
import { mergeEvents, reduceEvents, ReplayError } from '../events'
import type { Event, ReplayReason } from '../events'
import type { Scheduler } from '../scheduler'
import { normalizeLog, LogError } from '../log'
import type { Settings, SettingsHistory, SettingsHistoryRecord } from '../storage'

/** An event log and settings, either stored on the device or read from a backup. */
export interface RestoreSource {
  readonly version?: number
  readonly settingsHistory?: SettingsHistory
  readonly events: readonly Event[]
  readonly settings: Settings
}

/** Where an event sits in one source: its 0-based position and the event itself. */
export interface EventLocation {
  readonly index: number
  readonly total: number
  readonly event: Event
}

export type RestoreProblem =
  | { readonly kind: 'historyConflict' }
  /** The backup cannot be rebuilt on its own. */
  | { readonly kind: 'backup'; readonly reason: ReplayReason; readonly detail?: ReplayError['detail']; readonly backup?: EventLocation }
  /** One event ID has different contents in the backup and on the device. */
  | { readonly kind: 'conflict'; readonly backup: EventLocation; readonly device: EventLocation }
  /** Each source rebuilds alone, but their combination does not. */
  | { readonly kind: 'combined'; readonly reason: ReplayReason; readonly detail?: ReplayError['detail']; readonly backup?: EventLocation; readonly device?: EventLocation }

export interface RestorePlan {
  readonly history: readonly SettingsHistoryRecord[]
  /** Backup events missing from the device, in backup file order. */
  readonly events: readonly Event[]
  /** Backup setting keys the device lacks. */
  readonly settingKeys: readonly string[]
  readonly keptSettings: number
  readonly alreadyPresent: number
  readonly notesBefore: number
  readonly notesAfter: number
  /** Stored event count the plan was made against; the log is append-only, so any change alters it. */
  readonly deviceEvents: number
}

export type RestoreCheck = { readonly ok: true; readonly plan: RestorePlan } | { readonly ok: false; readonly problem: RestoreProblem }

/** Thrown by a storage adapter when stored data no longer matches the confirmed plan. */
export class StaleRestoreError extends Error {
  constructor() {
    super('Stored data changed since the restore was planned')
    this.name = 'StaleRestoreError'
  }
}

/** What the person confirmed, compared again inside the write. */
export interface RestoreExpectation {
  readonly historyIds: readonly string[]
  readonly eventIds: readonly string[]
  readonly settingKeys: readonly string[]
  readonly deviceEvents: number
}

function locator(events: readonly Event[]) {
  const positions = new Map<string, number>()
  events.forEach((event, index) => { if (!positions.has(event.id)) positions.set(event.id, index) })
  return (id: string): EventLocation | undefined => {
    const index = positions.get(id)
    return index === undefined ? undefined : { index, total: events.length, event: events[index]! }
  }
}

/**
 * Work out what restoring `backup` onto `device` would add, without writing.
 * Expected faults in the backup or the combination are returned as problems.
 * A device log that cannot be rebuilt throws, because every stored append was validated.
 */
export function planRestore(device: RestoreSource, backup: RestoreSource, scheduler: Scheduler): RestoreCheck {
  let history: readonly SettingsHistoryRecord[]
  try {
    history = missingHistory(device, backup)
  } catch (error) {
    if (error instanceof LogError) return { ok: false, problem: { kind: 'historyConflict' } }
    throw error
  }
  const inBackup = locator(backup.events)
  const onDevice = locator(device.events)
  try {
    reduceEvents(backup.events, scheduler)
  } catch (error) {
    if (!(error instanceof ReplayError)) throw error
    return { ok: false, problem: { kind: 'backup', reason: error.reason, detail: error.detail, backup: inBackup(error.eventId) } }
  }
  const notesBefore = reduceEvents(device.events, scheduler).notes.length

  let merged: Event[]
  try {
    merged = mergeEvents(device.events, backup.events)
  } catch (error) {
    if (!(error instanceof ReplayError) || error.reason !== 'conflictingId') throw error
    return { ok: false, problem: { kind: 'conflict', backup: inBackup(error.eventId)!, device: onDevice(error.eventId)! } }
  }
  let notesAfter: number
  try {
    checkDeckPairs(merged, device, backup)
    notesAfter = reduceEvents(merged, scheduler).notes.length
  } catch (error) {
    if (!(error instanceof ReplayError)) throw error
    return { ok: false, problem: { kind: 'combined', reason: error.reason, detail: error.detail, backup: inBackup(error.eventId), device: inBackup(error.eventId) ? undefined : onDevice(error.eventId) } }
  }

  const additions = selectAdditions(device, backup)
  return {
    ok: true,
    plan: {
      history,
      events: additions.events,
      settingKeys: additions.settingKeys,
      keptSettings: Object.keys(backup.settings).length - additions.settingKeys.length,
      alreadyPresent: backup.events.length - additions.events.length,
      notesBefore,
      notesAfter,
      deviceEvents: device.events.length,
    },
  }
}

/** Settings history is an independent log. Its records never overwrite live settings. */
function missingHistory(device: RestoreSource, backup: RestoreSource): SettingsHistoryRecord[] {
  if ((backup.version !== undefined && backup.version !== 1 && backup.version !== 2)
    || (backup.version === 1 && (backup.settingsHistory || backup.events.some(event => event.schemaVersion !== 1)))
    || (backup.version === 2 && !backup.settingsHistory)) throw new BackupFormatError('$.version')
  for (const history of [device.settingsHistory, backup.settingsHistory]) {
    if (history && (history.version !== 1 || !Array.isArray(history.records))) throw new BackupFormatError('$.settingsHistory')
  }
  const stored = device.settingsHistory?.records ?? []
  const present = new Set(stored.map(record => record.id))
  const incoming = backup.settingsHistory?.records ?? []
  return normalizeLog([...stored, ...incoming]).filter(record => !present.has(record.id))
}

/** Backup events whose IDs are not on the device, in backup order, and backup setting keys the device lacks. */
function selectAdditions(device: RestoreSource, backup: RestoreSource) {
  const present = new Set(device.events.map(event => event.id))
  const added = new Set<string>()
  const events = backup.events.filter(event => {
    if (present.has(event.id) || added.has(event.id)) return false
    added.add(event.id)
    return true
  })
  const settingKeys = Object.keys(backup.settings).filter(key => !Object.prototype.hasOwnProperty.call(device.settings, key))
  return { events, settingKeys }
}

/** The parts of a plan to compare again inside the write. */
export function expectationOf(plan: RestorePlan): RestoreExpectation {
  return { historyIds: plan.history.map(item => item.id), eventIds: plan.events.map(event => event.id), settingKeys: plan.settingKeys, deviceEvents: plan.deviceEvents }
}

/**
 * Check a confirmed restore against the stored data inside the write, with one replay.
 * Returns what to write, or null when the stored data changed or the combination is no
 * longer valid. Relies on planRestore having checked the same backup alone, and on the
 * stored log being valid, so neither is replayed again here.
 */
export function verifyRestore(device: RestoreSource, backup: RestoreSource, expected: RestoreExpectation, scheduler: Scheduler): Pick<RestorePlan, 'events' | 'settingKeys' | 'history'> | null {
  if (device.events.length !== expected.deviceEvents) return null
  const additions = selectAdditions(device, backup)
  const same = (a: readonly string[], b: readonly string[]) => a.length === b.length && a.every((value, i) => value === b[i])
  if (!same(additions.events.map(event => event.id), expected.eventIds) || !same(additions.settingKeys, expected.settingKeys)) return null
  try {
    const history = missingHistory(device, backup)
    if (!same(history.map(item => item.id), expected.historyIds)) return null
    const merged = mergeEvents(device.events, backup.events)
    checkDeckPairs(merged, device, backup)
    reduceEvents(merged, scheduler)
    return { ...additions, history }
  } catch (error) {
    if (error instanceof ReplayError || error instanceof LogError) return null
    throw error
  }
}

/** The settings after restoring: stored values win, missing backup keys are added. */
export function restoredSettings(device: Settings, backup: Settings, keys: readonly string[]): Settings {
  // fromEntries defines own properties, so a "__proto__" key stays an ordinary setting.
  return Object.fromEntries([...Object.entries(device), ...keys.map(key => [key, backup[key]!] as const)])
}

/** The backup file is not a supported JSON backup. `path` names the first invalid value. */
export class BackupFormatError extends Error {
  eventCount?: number
  unsupportedVersion?: number
  constructor(readonly path: string) {
    super(`Invalid or unsupported JSON backup at ${path}`)
    this.name = 'BackupFormatError'
  }
}


/** A merge can interleave both deck creations before either first note.
 * Reject differing final pairs even when the merged log alone would replay. */
function checkDeckPairs(merged: readonly Event[], device: RestoreSource, backup: RestoreSource) {
  function latest(source: RestoreSource) {
    const ids = new Set(source.events.filter(event => event.type === 'deckChanged').map(event => event.id))
    const result = new Map<string, Extract<Event, { type: 'deckChanged' }>>()
    for (const event of merged) {
      if (event.type === 'deckChanged' && ids.has(event.id)) result.set(event.deck.id, event)
    }
    return result
  }
  const local = latest(device)
  const incoming = latest(backup)
  for (const event of merged) {
    if (event.type !== 'deckChanged') continue
    const a = local.get(event.deck.id)
    const b = incoming.get(event.deck.id)
    if (!a || !b || samePair(a.deck, b.deck)) continue
    if (event !== a && event !== b) continue
    const later = event === a ? b : a
    const key = event.deck.targetLanguageCode === later.deck.targetLanguageCode ? 'baseLanguageCode' : 'targetLanguageCode'
    throw new ReplayError('Conflicting deck languages', 'deckLanguageChange', later.id, { from: event.deck[key], to: later.deck[key] })
  }
}
