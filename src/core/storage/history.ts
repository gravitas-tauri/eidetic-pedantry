import { canonical, LogError, normalizeLog, orderedHistoryHeads, orderingTime, validTime } from '../log'
import type { JsonValue } from '../model'
import { defaultSession, defaultPreferences, validPreferences } from '../preferences'
import type { Settings, SettingsHistory, SettingsHistoryRecord as RecordItem } from './index'

const defaults: Settings = { ...defaultPreferences(), studySession: defaultSession }
export type Sources = { now(): string, generate(): string }
type Data = {
  format: 'setting-v1'
  key: string
  parents: string[]
  reportedAt: string | null
  value: JsonValue
  initial?: boolean
  selected?: string
}
type Item = Omit<RecordItem, 'data'> & { data: Data }
type Option = { id: string, value: JsonValue, reportedAt: string | null, timestamp: string }
export type Conflict = { key: string, options: Option[] }

/** Check a stored history before using its records. */
export function historyRecords(history?: SettingsHistory): readonly RecordItem[] {
  if (history === undefined) return []
  if (history.version !== 1 || !Array.isArray(history.records)) throw new Error('Invalid settings history')
  return history.records
}

const visibilityPrefix = 'cardVisibility:'

export function isCardVisibility(key: string, value: JsonValue | undefined): boolean {
  return key.startsWith(visibilityPrefix) && key.length > visibilityPrefix.length
    && (value === 'active' || value === 'suspended' || (typeof value === 'string' && validTime(value)))
}

/** Card visibility never asks for a choice, so its records cannot affect one. */
export function choiceRecords(records: readonly RecordItem[]): readonly RecordItem[] {
  return records.filter(({ data }) => {
    const { format, key } = (data ?? {}) as Partial<Data>
    return format !== 'setting-v1' || typeof key !== 'string' || !key.startsWith(visibilityPrefix)
  })
}

/** Settings whose changes are recorded. Leaves out values this version cannot read. */
function values(settings: Settings): Settings {
  return {
    ...Object.fromEntries(Object.entries(settings).filter(([key, value]) => isCardVisibility(key, value))),
    ...(validPreferences(settings.preferences) ? settings.preferences : {}),
    ...(settings.studySession !== undefined ? { studySession: settings.studySession } : {}),
  }
}

/** The latest records of each setting, in order of time then ID. */
function replay(records: readonly RecordItem[]) {
  const entries = []
  const options = new Map<string, Option>()
  for (const record of normalizeLog(records)) {
    const data = record.data as Data
    if (data?.format !== 'setting-v1') continue
    const { key, parents, reportedAt, value, selected, initial } = data
    const chosen = selected && options.get(selected)
    if (typeof key !== 'string' || !(Object.prototype.hasOwnProperty.call(defaults, key) || isCardVisibility(key, value)) || !Array.isArray(parents)
      || value === undefined || (reportedAt !== null && (!validTime(reportedAt) || reportedAt > record.timestamp))
      || (initial !== undefined && (typeof initial !== 'boolean' || (initial && parents.length)))
      || (record.kind === 'decision' ? !chosen || !parents.includes(selected!) || canonical(chosen.value) !== canonical(value) : selected !== undefined)
      || (Object.prototype.hasOwnProperty.call(defaultPreferences(), key) && !validPreferences({ ...defaultPreferences(), [key]: value }))) {
      throw new LogError('invalidMetadata', record.id)
    }
    const option = chosen || { id: record.id, timestamp: record.timestamp, value, reportedAt }
    options.set(record.id, option)
    entries.push({ id: record.id, timestamp: record.timestamp, history: key, parentIds: parents, initial, option })
  }
  const heads = new Map<string, typeof entries>()
  for (const head of orderedHistoryHeads(entries)) {
    const held = heads.get(head.history)
    if (held) held.push(head)
    else heads.set(head.history, [head])
  }
  return heads
}

/**
 * Apply competing changes in order, as if made on one device, where burying never shortens a suspension.
 * A state without a time gives way to any recorded change. Without one, prefer the state that hides the card longest.
 */
function resolveVisibility(heads: readonly { option: Option }[]): JsonValue {
  const recorded = heads.filter(({ option }) => option.reportedAt !== null).map(({ option }) => option.value)
  if (recorded.length) return recorded.reduce((current, next) => current === 'suspended' && next !== 'active' ? current : next)
  // Every time sorts before "suspended".
  const hidden = heads.map(({ option }) => String(option.value)).filter(value => value !== 'active').sort()
  return hidden[hidden.length - 1] ?? 'active'
}

function entry(key: string, value: JsonValue, parents: readonly { id: string, timestamp: string }[], sources: Sources, initial = false): Item {
  const reportedAt = sources.now()
  return { id: sources.generate(), timestamp: orderingTime(reportedAt, parents), kind: 'entry',
    data: { format: 'setting-v1', key, value, reportedAt, parents: parents.map(p => p.id), initial } }
}

export function recordSettings(records: readonly RecordItem[], current: Settings, next: Settings, sources: Sources) {
  const heads = replay(records)
  const before = values(current)
  const after = values(next)
  const result = [...records]
  for (const [key, fallback] of Object.entries(defaults)) {
    let parents = heads.get(key) ?? []
    if (!parents.length) {
      const root = entry(key, fallback, [], sources, true)
      result.push(root)
      parents = replay([root]).get(key)!
      if (before[key] !== undefined) {
        const prior = legacyEntry(key, before[key]!)
        result.push(prior)
        parents = replay([root, prior]).get(key)!
      }
    }
    if (before[key] === undefined && canonical(after[key]) === canonical(fallback)) continue
    if (canonical(before[key]) !== canonical(after[key])) result.push(entry(key, after[key] === undefined ? fallback : after[key], parents, sources))
  }
  for (const key of new Set([...Object.keys(before), ...Object.keys(after)])) {
    if (Object.prototype.hasOwnProperty.call(defaults, key)) continue
    let parents: readonly { id: string, timestamp: string }[] = heads.get(key) ?? []
    if (!parents.length && before[key] !== undefined) {
      parents = [legacyEntry(key, before[key])]
      result.push(legacyEntry(key, before[key]))
    }
    const value = after[key] ?? 'active'
    if (canonical(before[key]) !== canonical(value)) result.push(entry(key, value, parents, sources))
  }
  replay(result)
  return { version: 1 as const, records: result }
}

function legacyEntry(key: string, value: JsonValue): RecordItem {
  return {
    id: 'legacy:' + canonical([key, value]), timestamp: '0001-01-01T00:00:00.000Z', kind: 'entry',
    data: { format: 'setting-v1', key, value, parents: [], reportedAt: null },
  }
}

/** Plain backups carry no reliable clock. Stable synthetic IDs make re-import idempotent. */
export function withLegacy(records: readonly RecordItem[], settings: Settings): RecordItem[] {
  const heads = replay(records)
  const result = [...records]
  for (const [key, value] of Object.entries(values(settings))) {
    const existing = heads.get(key)
    if (existing) {
      // A snapshot that contradicts its own history cannot safely replace a choice.
      if (!existing.some(head => canonical(head.option.value) === canonical(value))) throw new LogError('invalidMetadata', key)
      continue
    }
    result.push(legacyEntry(key, value))
  }
  return result
}

export function mergeSettings(records: readonly RecordItem[], base: Settings, choices?: readonly string[], sources?: Sources) {
  const heads = replay(records)
  const settings = { ...base }
  const conflicts: Conflict[] = []
  const decisions: RecordItem[] = []
  for (const [key, fallback] of Object.entries(defaults)) {
    const parents = heads.get(key)
    if (!parents) continue
    const edits = parents.filter(p => !p.initial)
    const candidates = (edits.length ? edits : parents).map(p => p.option)
    candidates.sort((a, b) => a.timestamp === b.timestamp ? (a.id < b.id ? -1 : 1) : a.timestamp < b.timestamp ? -1 : 1)
    // Keep the latest representative per value, but reconcile every parent.
    const latest = new Map<string, Option>()
    for (const option of candidates) {
      const value = canonical(option.value)
      latest.delete(value)
      latest.set(value, option)
    }
    const options = [...latest.values()]
    let current = options[options.length - 1]!
    if (edits.length && options.length > 1) {
      const choice = choices?.[conflicts.length]
      conflicts.push({ key, options })
      if (!sources) continue
      const selected = options.find(o => o.id === choice)
      if (!selected) throw new LogError('invalidMetadata', key)
      current = selected
      const dependencies: { id: string, timestamp: string }[] = [...parents]
      let selectedId = parents.find(p => p.option.id === choice)!.id
      if (options.some(o => o !== selected && o.timestamp >= selected.timestamp)) {
        const replacement = entry(key, selected.value, parents, sources)
        decisions.push(replacement)
        dependencies.push(replacement)
        selectedId = replacement.id
      }
      const decision = entry(key, current.value, dependencies, sources)
      decisions.push({ ...decision, kind: 'decision', data: { ...decision.data, selected: selectedId } })
    }
    if (!edits.length && canonical(current.value) === canonical(fallback) && values(settings)[key] === undefined) continue
    if (key === 'studySession') settings.studySession = current.value
    else if (settings.preferences === undefined || validPreferences(settings.preferences)) {
      settings.preferences = { ...(settings.preferences ?? defaultPreferences()), [key]: current.value }
    } else throw new LogError('invalidMetadata', key)
  }
  for (const [key, parents] of heads) if (key.startsWith(visibilityPrefix)) settings[key] = resolveVisibility(parents)
  if (decisions.length) replay([...records, ...decisions])
  return { settings, conflicts, decisions }
}
