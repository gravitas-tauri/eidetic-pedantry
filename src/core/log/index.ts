interface Entry {
  readonly id: string
  readonly timestamp: string
}

export class LogError extends Error {
  constructor(readonly reason: 'invalidMetadata' | 'conflictingId' | 'invalidAncestry', readonly id: string) {
    super(reason)
  }
}

export function validTime(time: string): boolean {
  return typeof time === 'string' && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(time)
    && Number.isFinite(Date.parse(time)) && new Date(time).toISOString() === time
}

/** Pass only direct parents and prerequisites. Never adjust the device reading in place. */
export function orderingTime(reportedTime: string, dependencies: readonly Entry[]): string {
  if (!validTime(reportedTime)) throw new Error('Invalid current timestamp')
  let latest = ''
  for (const dependency of dependencies) {
    if (!validTime(dependency.timestamp)) throw new LogError('invalidMetadata', dependency.id)
    if (dependency.timestamp > latest) latest = dependency.timestamp
  }
  if (latest < reportedTime) return reportedTime
  if (latest === '9999-12-31T23:59:59.999Z') throw new Error('Cannot advance event timestamp')
  return new Date(Date.parse(latest) + 1).toISOString()
}

export function canonical(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonical).join(',')}]`
  if (value !== null && typeof value === 'object') {
    const object = value as Record<string, unknown>
    return `{${Object.keys(object).sort().map(key => `${JSON.stringify(key)}:${canonical(object[key])}`).join(',')}}`
  }
  return JSON.stringify(value) ?? 'undefined'
}

/** Union of concatenated JSON logs. Shares immutable entries for efficient replay. */
export function normalizeLog<T extends Entry>(entries: readonly T[], validate?: (entry: T) => void): T[] {
  const unique = new Map<string, T>()
  for (const entry of entries) {
    if (typeof entry.id !== 'string' || !entry.id || !validTime(entry.timestamp)) {
      throw new LogError('invalidMetadata', typeof entry.id === 'string' ? entry.id : '')
    }
    validate?.(entry)
    const existing = unique.get(entry.id)
    if (existing && canonical(existing) !== canonical(entry)) throw new LogError('conflictingId', entry.id)
    unique.set(entry.id, entry)
  }
  return [...unique.values()].sort((a, b) => a.timestamp < b.timestamp ? -1 : a.timestamp > b.timestamp ? 1 : a.id < b.id ? -1 : a.id > b.id ? 1 : 0)
}

export interface Change extends Entry {
  readonly history: string
  /** null means unknown ancestry, [] means a known root. */
  readonly parentIds: readonly string[] | null
  readonly prerequisiteIds?: readonly string[]
}

/** Validate the complete combined history. Only parents cease to be heads. */
export function historyHeads<T extends Change>(entries: readonly T[]): T[] {
  return orderedHistoryHeads(normalizeLog(entries))
}

/** For callers that already validated IDs and sorted the union with normalizeLog. */
export function orderedHistoryHeads<T extends Change>(entries: readonly T[]): T[] {
  const seen = new Map<string, T>()
  const heads = new Map<string, T>()
  for (const entry of entries) {
    const references = new Set<string>()
    function check(id: string, parent: boolean) {
      const prior = seen.get(id)
      if (!prior || prior.timestamp >= entry.timestamp || references.has(id)
        || (parent && prior.history !== entry.history)) {
        throw new LogError('invalidAncestry', entry.id)
      }
      references.add(id)
      if (parent) heads.delete(id)
    }
    for (const id of entry.parentIds ?? []) check(id, true)
    for (const id of entry.prerequisiteIds ?? []) check(id, false)
    seen.set(entry.id, entry)
    heads.set(entry.id, entry)
  }
  return [...heads.values()]
}
