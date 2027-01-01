import type { SavedLexeme } from '../ports/LexiconStore'
import { isCardVisibility, mergeSettings, withLegacy, type Conflict, type Sources } from '../storage/history'
import { canonical } from '../log'
import { deckNameKey, DEFAULT_DECK_ID, samePair, type Deck, type JsonValue } from '../model'
import { mergeEvents, reduceEvents, ReplayError, visibleParent } from '../events'
import type { Event, ReplayReason } from '../events'
import { competingDeletion } from '../events/divergence'
import type { Scheduler } from '../scheduler'
import { normalizeLog, LogError } from '../log'
import type { Settings, SettingsHistory, SettingsHistoryRecord } from '../storage'

/** An event log and settings, either stored on the device or read from a backup. */
export interface RestoreSource {
  readonly savedLexemes?: readonly SavedLexeme[]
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

export interface SourceLocation extends EventLocation {
  readonly source: 'backup' | 'device'
}

export type RestoreProblem =
  | { readonly kind: 'historyConflict' }
  /** The backup cannot be rebuilt on its own. */
  | { readonly kind: 'backup'; readonly reason: ReplayReason; readonly detail?: ReplayError['detail']; readonly backup?: EventLocation }
  /** One event ID has different contents in the backup and on the device. */
  | { readonly kind: 'conflict'; readonly backup: EventLocation; readonly device: EventLocation }
  /** One side deleted a note and the other changed it without knowing. */
  | { readonly kind: 'deletedNote'; readonly deletion: SourceLocation; readonly edit: SourceLocation }
  /** Each source rebuilds alone, but their combination does not. */
  | { readonly kind: 'combined'; readonly reason: ReplayReason; readonly detail?: ReplayError['detail']; readonly backup?: EventLocation; readonly device?: EventLocation }

export interface RestorePlan {
  readonly conflicts: Conflict[]
  readonly snapshot?: string
  readonly savedLexemes: readonly SavedLexeme[]
  readonly history: readonly SettingsHistoryRecord[]
  /** Backup events missing from the device, in backup file order. */
  readonly events: readonly Event[]
  /** Backup setting keys the device lacks. */
  readonly settingKeys: readonly string[]
  readonly keptSettings: number
  readonly alreadyPresent: number
  readonly decksBefore: number
  readonly decksAfter: number
  readonly deckDeletions: number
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
  readonly choices?: readonly string[]
  readonly snapshot?: string
  readonly lexemeIds?: readonly string[]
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
  const additions = selectAdditions(device, backup)
  let history: readonly SettingsHistoryRecord[]
  let conflicts: Conflict[]
  try {
    history = missingHistory(device, backup)
    conflicts = mergeSettings([...(device.settingsHistory?.records ?? []), ...history], restoredSettings(device.settings, backup.settings, additions.settingKeys)).conflicts
  } catch (error) {
    if (error instanceof LogError) return { ok: false, problem: { kind: 'historyConflict' } }
    throw error
  }
  const inBackup = locator(backup.events)
  const onDevice = locator(device.events)
  try {
    replayRestore(backup.events, scheduler)
  } catch (error) {
    if (!(error instanceof ReplayError)) throw error
    return { ok: false, problem: { kind: 'backup', reason: error.reason, detail: error.detail, backup: inBackup(error.eventId) } }
  }
  const before = reduceEvents(device.events, scheduler)

  let merged: Event[]
  try {
    merged = mergeEvents(device.events, backup.events)
  } catch (error) {
    if (!(error instanceof ReplayError) || error.reason !== 'conflictingId') throw error
    return { ok: false, problem: { kind: 'conflict', backup: inBackup(error.eventId)!, device: onDevice(error.eventId)! } }
  }
  const competing = competingDeletion(merged, [device.events, backup.events])
  if (competing) {
    // Neither source holds both, so each event is in exactly one of them.
    const locate = ({ id }: Event): SourceLocation => {
      const location = inBackup(id)
      return location ? { ...location, source: 'backup' } : { ...onDevice(id)!, source: 'device' }
    }
    return { ok: false, problem: { kind: 'deletedNote', deletion: locate(competing.deletion), edit: locate(competing.edit) } }
  }
  let after: ReturnType<typeof reduceEvents>
  try {
    checkDeckPairs(merged, [device.events, backup.events])
    after = replayRestore(merged, scheduler)
  } catch (error) {
    if (!(error instanceof ReplayError)) throw error
    return { ok: false, problem: { kind: 'combined', reason: error.reason, detail: error.detail, backup: inBackup(error.eventId), device: inBackup(error.eventId) ? undefined : onDevice(error.eventId) } }
  }

  return {
    ok: true,
    plan: {
      savedLexemes: additions.savedLexemes, history, conflicts, snapshot: snapshot(device),
      events: additions.events,
      settingKeys: additions.settingKeys,
      keptSettings: Object.keys(backup.settings).length - additions.settingKeys.length,
      alreadyPresent: backup.events.length - additions.events.length,
      decksBefore: before.decks.length,
      decksAfter: after.decks.length,
      deckDeletions: additions.events.filter(event => event.type === 'deckDeleted').length,
      notesBefore: before.notes.length,
      notesAfter: after.notes.length,
      deviceEvents: device.events.length,
    },
  }
}

/** Names may be reused after deletion. Only the final live decks must be distinct. */
export function replayRestore(events: readonly Event[], scheduler: Scheduler) {
  const result = reduceEvents(events, scheduler, { rejectReusedCardIds: true })
  const names = new Set<string>()
  for (const deck of result.decks) {
    const key = deckNameKey(deck.name)
    let reason: ReplayReason | undefined
    if (!key) reason = 'blankDeckName'
    else if (deck.id === DEFAULT_DECK_ID && deck.name !== 'Default') reason = 'renameDefaultDeck'
    else if (deck.id !== DEFAULT_DECK_ID && key === 'default') reason = 'reservedDeckName'
    else if (names.has(key)) reason = 'duplicateDeckName'
    if (reason) {
      const [eventId] = visibleParent(events, 'deck', deck.id)
      throw new ReplayError('Invalid live deck name', reason, eventId!)
    }
    names.add(key)
  }
  return result
}

function snapshot(device: RestoreSource) {
  const records = device.settingsHistory?.records ?? []
  return records.length ? canonical([device.settings, records]) : undefined
}

function missingHistory(device: RestoreSource, backup: RestoreSource): SettingsHistoryRecord[] {
  if ((backup.version !== undefined && backup.version !== 1 && backup.version !== 2)
    || (backup.version === 1 && (backup.savedLexemes || backup.settingsHistory || backup.events.some(event => event.schemaVersion !== 1)))
    || (backup.version === 2 && !backup.settingsHistory)) throw new BackupFormatError('$.version')
  for (const history of [device.settingsHistory, backup.settingsHistory]) {
    if (history && (history.version !== 1 || !Array.isArray(history.records))) throw new BackupFormatError('$.settingsHistory')
  }
  const stored = device.settingsHistory?.records ?? []
  const present = new Set(stored.map(record => record.id))
  const incoming = backup.settingsHistory?.records ?? []
  // A plain card state has no time to compare, so it never replaces one on the device.
  const restored = withLegacy(incoming, backup.settings).filter(({ data }, i) => {
    if (i < incoming.length) return true
    const { key, value } = data as { key: string, value: JsonValue }
    return !isCardVisibility(key, value) || !Object.prototype.hasOwnProperty.call(device.settings, key)
  })
  return normalizeLog([...withLegacy(stored, device.settings), ...restored]).filter(record => !present.has(record.id))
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
  const versions = new Map(device.savedLexemes?.map(item => [item.lexeme.id, item.version]))
  const savedLexemes = (backup.savedLexemes ?? []).filter(item => item.version > (versions.get(item.lexeme.id) ?? ''))
  return { events, settingKeys, savedLexemes }
}

/** The parts of a plan to compare again inside the write. */
export function expectationOf(plan: RestorePlan, choices?: readonly string[]): RestoreExpectation {
  return { lexemeIds: plan.savedLexemes.map(item => item.lexeme.id), ...(choices && { choices }), ...(plan.snapshot && { snapshot: plan.snapshot }), historyIds: plan.history.map(item => item.id), eventIds: plan.events.map(event => event.id), settingKeys: plan.settingKeys, deviceEvents: plan.deviceEvents }
}

/**
 * Check a confirmed restore against the stored data inside the write, with one replay.
 * Returns what to write, or null when the stored data changed or the combination is no
 * longer valid. Relies on planRestore having checked the same backup alone, and on the
 * stored log being valid, so neither is replayed again here.
 */
export function verifyRestore(device: RestoreSource, backup: RestoreSource, expected: RestoreExpectation, scheduler: Scheduler, sources?: Sources): Pick<RestorePlan, 'events' | 'settingKeys' | 'history' | 'savedLexemes'> & { settings: Settings } | null {
  if (snapshot(device) !== expected.snapshot || device.events.length !== expected.deviceEvents) return null
  const additions = selectAdditions(device, backup)
  const same = (a: readonly string[], b: readonly string[]) => a.length === b.length && a.every((value, i) => value === b[i])
  if (!same(additions.savedLexemes.map(item => item.lexeme.id), expected.lexemeIds ?? [])) return null
  if (!same(additions.events.map(event => event.id), expected.eventIds) || !same(additions.settingKeys, expected.settingKeys)) return null
  try {
    const history = missingHistory(device, backup)
    if (!same(history.map(item => item.id), expected.historyIds)) return null
    const merged = mergeEvents(device.events, backup.events)
    if (competingDeletion(merged, [device.events, backup.events])) return null
    checkDeckPairs(merged, [device.events, backup.events])
    replayRestore(merged, scheduler)
    const base = restoredSettings(device.settings, backup.settings, additions.settingKeys)
    const result = mergeSettings([...(device.settingsHistory?.records ?? []), ...history], base, expected.choices, sources)
    if (result.conflicts.length && !sources) return null
    return { ...additions, history: [...history, ...result.decisions], settings: result.settings }
  } catch (error) {
    if (error instanceof ReplayError || error instanceof LogError) return null
    throw error
  }
}

/** Base snapshot before applying setting histories. Preserve unknown keys. */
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


/** A merge can interleave several deck creations before the first note.
 * Reject differing final pairs even when the merged log alone would replay. */
export function checkDeckPairs(merged: readonly Event[], logs: readonly (readonly Event[])[]) {
  const finals = new Set<string>()
  for (const log of logs) {
    const ids = new Set(log.filter(event => event.type === 'deckChanged').map(event => event.id))
    const latest = new Map<string, string>()
    for (const event of merged) if (event.type === 'deckChanged' && ids.has(event.id)) latest.set(event.deck.id, event.id)
    for (const id of latest.values()) finals.add(id)
  }
  const first = new Map<string, Deck>()
  for (const event of merged) {
    if (event.type !== 'deckChanged' || !finals.has(event.id)) continue
    const deck = first.get(event.deck.id)
    if (!deck) first.set(event.deck.id, event.deck)
    else if (!samePair(deck, event.deck)) {
      const key = deck.targetLanguageCode === event.deck.targetLanguageCode ? 'baseLanguageCode' : 'targetLanguageCode'
      throw new ReplayError('Conflicting deck languages', 'deckLanguageChange', event.id, { from: deck[key], to: event.deck[key] })
    }
  }
}
