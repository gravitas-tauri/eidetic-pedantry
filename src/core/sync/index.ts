import { mergeEvents, ReplayError, type Event } from '../events'
import { canonical, LogError, normalizeLog } from '../log'
import type { SavedLexeme } from '../ports/LexiconStore'
import { defaultPreferences, defaultSession, validPreferences } from '../preferences'
import { checkDeckPairs, replayRestore } from '../restore'
import type { Scheduler } from '../scheduler'
import type { Settings, SettingsHistory, SettingsHistoryRecord } from '../storage'
import { mergeSettings, withLegacy, type Conflict, type Sources } from '../storage/history'

/** Competing latest changes to one note, in replay order. A deletion can be one of them. */
export interface DivergentNote {
  readonly noteId: string
  readonly heads: readonly Event[]
}

/** `source` and `sources` are positions in the combined logs. */
export type CombineProblem =
  /** This log cannot be rebuilt on its own. */
  | { readonly kind: 'source'; readonly source: number; readonly error: ReplayError }
  /** One event ID has different contents in these logs. */
  | { readonly kind: 'conflict'; readonly sources: readonly number[]; readonly error: ReplayError }
  | { readonly kind: 'divergentNotes'; readonly notes: readonly DivergentNote[] }
  /** Each log rebuilds alone, but their combination does not. These logs hold the rejected event. */
  | { readonly kind: 'combined'; readonly sources: readonly number[]; readonly error: ReplayError }

export type CombineResult =
  | { readonly ok: true; readonly events: readonly Event[] }
  | { readonly ok: false; readonly problem: CombineProblem }

/**
 * Union complete event logs in replay order, whatever order they arrive in.
 * Returns the first problem found rather than a partial history. Leaves the logs unchanged.
 */
export function combineLogs(logs: readonly (readonly Event[])[], scheduler: Scheduler): CombineResult {
  for (const [source, log] of logs.entries()) {
    const error = replayFault(() => replayRestore(log, scheduler))
    if (error) return { ok: false, problem: { kind: 'source', source, error } }
  }
  const holding = (id: string) => logs.flatMap((log, source) => log.some(event => event.id === id) ? [source] : [])

  let events: Event[] = []
  const conflict = replayFault(() => { events = mergeEvents(logs.flat(), []) })
  if (conflict) return { ok: false, problem: { kind: 'conflict', sources: holding(conflict.eventId), error: conflict } }

  // Check before replay, which can hide one edit or reject an edit that follows a deletion.
  const notes = divergentNotes(events, logs)
  if (notes.length) return { ok: false, problem: { kind: 'divergentNotes', notes } }

  const error = replayFault(() => {
    checkDeckPairs(events, logs)
    replayRestore(events, scheduler)
  })
  if (error) return { ok: false, problem: { kind: 'combined', sources: holding(error.eventId), error } }
  return { ok: true, events }
}

function replayFault(action: () => void): ReplayError | undefined {
  try {
    action()
  } catch (error) {
    if (error instanceof ReplayError) return error
    throw error
  }
}

function divergentNotes(events: readonly Event[], logs: readonly (readonly Event[])[]): DivergentNote[] {
  const histories = new Map<string, Event[]>()
  for (const event of events) {
    const id = event.type === 'noteAdded' || event.type === 'noteEdited' ? event.note.id
      : event.type === 'noteDeleted' ? event.noteId : undefined
    if (id === undefined) continue
    const history = histories.get(id)
    if (history) history.push(event)
    else histories.set(id, [event])
  }
  const sources = logs.map(log => new Set(log.map(event => event.id)))
  const result: DivergentNote[] = []
  for (const [noteId, changes] of histories) {
    const heads = noteHeads(changes, sources)
    const versions = new Set(heads.map(event => canonical('note' in event ? event.note : null)))
    if (versions.size > 1) result.push({ noteId, heads })
  }
  return result
}

/**
 * Explicit parents show what a change supersedes. Version 1 changes have none, so one supersedes
 * an earlier change only if every log holding it also holds the earlier change.
 */
function noteHeads(changes: readonly Event[], sources: readonly ReadonlySet<string>[]): Event[] {
  const superseded = new Set<string>()
  changes.forEach((event, i) => {
    if (event.schemaVersion === 2) {
      for (const id of event.parentIds) superseded.add(id)
      return
    }
    const holders = sources.filter(ids => ids.has(event.id))
    for (const { id } of changes.slice(0, i)) if (holders.every(ids => ids.has(id))) superseded.add(id)
  })
  return changes.filter(event => !superseded.has(event.id))
}

/** A saved lexeme ID or setting key, and the positions of the inputs that disagree about it. */
export interface CopyConflict {
  readonly id: string
  readonly sources: readonly number[]
}

export type CopyMerge<T> =
  | { readonly ok: true; readonly value: T }
  | { readonly ok: false; readonly conflicts: readonly CopyConflict[] }

/** Keep the newest version of each saved lexeme, in ID order. Older versions may differ freely. */
export function mergeSavedLexemes(sources: readonly (readonly SavedLexeme[])[]): CopyMerge<readonly SavedLexeme[]> {
  const newest = new Map<string, Copy<SavedLexeme>[]>()
  for (const [source, items] of sources.entries()) for (const value of items) {
    const { id } = value.lexeme
    const copies = newest.get(id)
    const version = copies?.[0]!.value.version
    if (!copies || value.version > version!) newest.set(id, [{ source, value }])
    else if (value.version === version) copies.push({ source, value })
  }
  const merged = agreed(newest)
  return merged.ok ? { ok: true, value: merged.value.map(([, item]) => item) } : merged
}

/**
 * Union the settings that carry no history. Leaves out the study session and valid preferences,
 * which are reconciled from their histories.
 */
export function mergeOpaqueSettings(sources: readonly Settings[]): CopyMerge<Settings> {
  const copies = new Map<string, Copy<Settings[string]>[]>()
  for (const [source, settings] of sources.entries()) for (const [key, value] of Object.entries(settings)) {
    if (key === 'studySession') continue
    const held = copies.get(key)
    if (held) held.push({ source, value })
    else copies.set(key, [{ source, value }])
  }
  if (copies.get('preferences')?.every(copy => validPreferences(copy.value))) copies.delete('preferences')
  const merged = agreed(copies)
  // fromEntries defines own properties, so a "__proto__" key stays an ordinary setting.
  return merged.ok ? { ok: true, value: Object.fromEntries(merged.value) } : merged
}

interface Copy<T> {
  readonly source: number
  readonly value: T
}

/** One value per ID, in ID order, or every ID whose copies differ. */
function agreed<T>(copies: ReadonlyMap<string, readonly Copy<T>[]>): CopyMerge<[string, T][]> {
  const value: [string, T][] = []
  const conflicts: CopyConflict[] = []
  for (const [id, held] of [...copies].sort(([a], [b]) => a < b ? -1 : 1)) {
    if (new Set(held.map(copy => canonical(copy.value))).size > 1) conflicts.push({ id, sources: held.map(copy => copy.source) })
    else value.push([id, held[0]!.value])
  }
  return conflicts.length ? { ok: false, conflicts } : { ok: true, value }
}

/** Everything one copy contributes to an exchange. */
export interface PortableHistory {
  readonly events: readonly Event[]
  readonly settings: Settings
  readonly settingsHistory: SettingsHistory
  readonly savedLexemes: readonly SavedLexeme[]
}

/** `sources` are positions in the merged histories. */
export type MergeProblem =
  | { readonly kind: 'events'; readonly problem: CombineProblem }
  | { readonly kind: 'savedLexemes' | 'opaqueSettings'; readonly conflicts: readonly CopyConflict[] }
  /** These settings histories are invalid, contradict their settings or disagree about one record. */
  | { readonly kind: 'settingsHistory'; readonly sources: readonly number[]; readonly error: LogError }

/** One option ID per conflict, in the order shown. `basis` comes from the plan that showed them. */
export interface SettingChoices {
  readonly basis: string
  readonly optionIds: readonly string[]
}

export type MergePlan =
  /** `history` includes any decisions just made. Persist it to avoid asking again. */
  | { readonly kind: 'ready'; readonly history: PortableHistory }
  | { readonly kind: 'choices'; readonly basis: string; readonly conflicts: readonly Conflict[] }
  | { readonly kind: 'problem'; readonly problem: MergeProblem }

/**
 * Work out the single history that every copy should hold, without writing.
 * Asks for choices again if they were made against different settings histories.
 * Uses `sources` only to record accepted choices.
 */
export function planMerge(histories: readonly PortableHistory[], scheduler: Scheduler, sources: Sources, choices?: SettingChoices): MergePlan {
  const log = combineLogs(histories.map(history => history.events), scheduler)
  if (!log.ok) return { kind: 'problem', problem: { kind: 'events', problem: log.problem } }
  const lexemes = mergeSavedLexemes(histories.map(history => history.savedLexemes))
  if (!lexemes.ok) return { kind: 'problem', problem: { kind: 'savedLexemes', conflicts: lexemes.conflicts } }
  const opaque = mergeOpaqueSettings(histories.map(history => history.settings))
  if (!opaque.ok) return { kind: 'problem', problem: { kind: 'opaqueSettings', conflicts: opaque.conflicts } }
  const base = { ...knownDefaults(histories), ...opaque.value }
  const combined = combineSettingsHistories(histories, base)
  if (!combined.ok) return { kind: 'problem', problem: combined.problem }

  const { records } = combined
  let { merged } = combined
  if (merged.conflicts.length) {
    const { conflicts } = merged
    const basis = canonical(records)
    const answered = choices?.basis === basis
      && conflicts.every(({ options }, i) => options.some(option => option.id === choices.optionIds[i]))
    if (!answered) return { kind: 'choices', basis, conflicts }
    merged = mergeSettings(records, base, choices.optionIds, sources)
  }
  return {
    kind: 'ready',
    history: {
      events: log.events, settings: merged.settings, savedLexemes: lexemes.value,
      settingsHistory: { version: 1, records: normalizeLog([...records, ...merged.decisions]) },
    },
  }
}

/** Union every settings record, giving plain settings without history a stable one, and apply them to `base`. */
function combineSettingsHistories(histories: readonly PortableHistory[], base: Settings):
  | { ok: true; records: readonly SettingsHistoryRecord[]; merged: ReturnType<typeof mergeSettings> }
  | { ok: false; problem: MergeProblem } {
  const logs: SettingsHistoryRecord[][] = []
  for (const [source, { settings, settingsHistory }] of histories.entries()) {
    try {
      const records = withLegacy(settingsHistory.records, settings)
      mergeSettings(records, settings)
      logs.push(records)
    } catch (error) {
      if (!(error instanceof LogError)) throw error
      return { ok: false, problem: { kind: 'settingsHistory', sources: [source], error } }
    }
  }
  try {
    const records = normalizeLog(logs.flat())
    return { ok: true, records, merged: mergeSettings(records, base) }
  } catch (error) {
    if (!(error instanceof LogError)) throw error
    const holding = logs.flatMap((log, source) => log.some(record => record.id === error.id) ? [source] : [])
    // A fault without a record comes from the combination as a whole.
    return { ok: false, problem: { kind: 'settingsHistory', sources: holding.length ? holding : [...logs.keys()], error } }
  }
}

/** Reconciliation leaves out untouched defaults. Start from them so a copy that holds them keeps them. */
function knownDefaults(histories: readonly PortableHistory[]): Settings {
  const held = (key: string) => histories.some(({ settings }) => settings[key] !== undefined)
  return {
    ...(held('preferences') && { preferences: defaultPreferences() }),
    ...(held('studySession') && { studySession: defaultSession }),
  }
}

/**
 * What to write so `local` holds everything in `merged`. Settings are undefined if they already match.
 * Throws if `merged` omits anything local, because committing it would leave the copies different.
 */
export function mergeAdditions(local: PortableHistory, merged: PortableHistory) {
  const settings = canonical(local.settings) === canonical(merged.settings) ? undefined : merged.settings
  const versions = new Map(local.savedLexemes.map(item => [item.lexeme.id, item.version]))
  const mergedVersions = new Map(merged.savedLexemes.map(item => [item.lexeme.id, item.version]))
  if (missing(merged.events, local.events).length
    || missing(merged.settingsHistory.records, local.settingsHistory.records).length
    || Object.keys(local.settings).some(key => !Object.prototype.hasOwnProperty.call(merged.settings, key))
    || [...versions].some(([id, version]) => !(mergedVersions.get(id)! >= version))) {
    throw new Error('Merged history omits local data')
  }
  return {
    events: missing(local.events, merged.events),
    records: missing(local.settingsHistory.records, merged.settingsHistory.records),
    settings,
    savedLexemes: merged.savedLexemes.filter(({ lexeme, version }) => {
      const held = versions.get(lexeme.id)
      return held === undefined || version > held
    }),
  }
}

/** Entries of `from` whose IDs `held` lacks. */
function missing<T extends { readonly id: string }>(held: readonly T[], from: readonly T[]): T[] {
  const ids = new Set(held.map(item => item.id))
  return from.filter(item => !ids.has(item.id))
}
