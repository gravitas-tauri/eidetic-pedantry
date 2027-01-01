import { mergeEvents, type Event } from '../../core/events'
import { applySeparations } from '../../core/events/decks'
import { nextTimestamp, type Storage } from '../../core/storage'
import type { Clock } from '../../core/ports/Clock'
import type { IdGenerator } from '../../core/ports/IdGenerator'
import { criteriaKey, normalise, validFilter, type Selection, type FilterStore, type Preferences } from '../../core/selection/saved'
import { demoMode, syncTestMode } from './storageMode'

const key = demoMode ? 'study.filters.demo.v1' : syncTestMode ? 'study.filters.sync-test.v1' : 'study.filters.v1'

export const sessionFilters: FilterStore = {
  read() {
    const raw = localStorage.getItem(key)
    if (raw === null) return { saved: [] }
    const data: Preferences = JSON.parse(raw)
    if (!Array.isArray(data.saved)) throw new Error('Invalid saved filters')
    const saved = data.saved.filter(validFilter)
    const last = validFilter(data.last) ? data.last : undefined
    const damaged = saved.length !== data.saved.length || (data.last !== undefined && !last)
    for (const item of saved) item.practice = normalise(item.practice)
    if (last) last.practice = normalise(last.practice)
    return { saved, last, ...(damaged && { repeatProblem: 'read' as const }) }
  },
  write(data) {
    localStorage.setItem(key, JSON.stringify(data))
  },
}

function identity(item: Selection) {
  return criteriaKey(item.practice)
}

export function loggedFilters(source: () => { storage: Storage, clock: Clock, ids: IdGenerator } | undefined) {
  let pendingRepeat: { previous?: Selection, next: Selection } | undefined

  function currentRepeat(local: Preferences) {
    if (!pendingRepeat) return local.last
    // Retry only against the selection we saw before the failed write.
    if (!local.repeatProblem && JSON.stringify(local.last) !== JSON.stringify(pendingRepeat.previous)) {
      pendingRepeat = undefined
      return local.last
    }
    return pendingRepeat.next
  }
  const imported = new Set<string>()

  function retryLocal(current: Preferences): Preferences {
    let local: Preferences
    try {
      local = sessionFilters.read()
    } catch {
      return { ...current, repeatProblem: 'read' }
    }
    if (local.repeatProblem) return { ...current, repeatProblem: 'read' }
    const last = currentRepeat(local)
    // Keep entries another tab added while the log transaction was committing.
    const remaining = local.saved.filter(item => !imported.has(identity(item)))
    if (pendingRepeat || remaining.length !== local.saved.length) {
      try {
        sessionFilters.write({ saved: remaining, last })
      } catch {
        return { ...current, last, repeatProblem: 'write' }
      }
    }
    pendingRepeat = undefined
    imported.clear()
    return remaining.length
      ? { saved: current.saved, last, repeatProblem: 'import' }
      : { saved: current.saved, last }
  }

  return {
    retryLocal,
    ...sessionFilters,
    async update(change: (data: Preferences) => Preferences) {
      const services = source()
      if (!services) throw new Error('Study unavailable')
      const { storage, clock, ids } = services
      let result: Preferences = { saved: [] }
      let repeatChange: { previous?: Selection, next: Selection } | undefined
      let legacy: Selection[] = []
      await storage.appendStudyChanges(history => {
        let local: Preferences = { saved: [] }
        try {
          local = sessionFilters.read()
          legacy = local.saved
        } catch {
          // Do not overwrite unreadable legacy data or block the independent event log.
          local.repeatProblem = 'read'
        }
        const current = new Map<string, Selection>()
        const seen = new Set<string>()
        const changes = applySeparations(history).filter(event => event.type === 'filterSaved' || event.type === 'filterDeleted')
        for (const event of mergeEvents(changes, [])) {
          if (event.type !== 'filterSaved' && event.type !== 'filterDeleted') continue
          const key = identity(event.filter)
          seen.add(key)
          if (event.type === 'filterSaved') current.set(key, event.filter)
          else current.delete(key)
        }
        // Import legacy entries only if this history has never mentioned them.
        const saved = [...current.values()]
        for (const item of local.saved) {
          const key = identity(item)
          if (seen.has(key)) continue
          seen.add(key)
          saved.push(item)
        }
        const last = currentRepeat(local)
        result = change({ last, saved })
        if (result.last && result.last !== last) repeatChange = { previous: local.last, next: result.last }
        const next = new Map(result.saved.map(item => [identity(item), item]))
        const additions: Event[] = []
        function record(type: 'filterSaved' | 'filterDeleted', item: Selection) {
          const id = ids.generate()
          const reportedAt = clock.now()
          const filter = { name: item.name, practice: normalise(item.practice) }
          additions.push({ type, filter, id, schemaVersion: 2, reportedAt, parentIds: [],
            timestamp: nextTimestamp(history, id, reportedAt) })
        }
        for (const [key, item] of current) if (!next.has(key)) record('filterDeleted', item)
        for (const [key, item] of next) if (current.get(key)?.name !== item.name) record('filterSaved', item)
        return additions
      }, true)
      // The transaction has committed. Never enqueue its edits again for a Repeat failure.
      if (repeatChange) pendingRepeat = repeatChange
      for (const item of legacy) imported.add(identity(item))
      return retryLocal(result)
    },
  }
}
