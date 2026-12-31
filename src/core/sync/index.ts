import { mergeEvents, ReplayError, type Event } from '../events'
import { canonical } from '../log'
import type { SavedLexeme } from '../ports/LexiconStore'
import { validPreferences } from '../preferences'
import { checkDeckPairs, replayRestore } from '../restore'
import type { Scheduler } from '../scheduler'
import type { Settings } from '../storage'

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
