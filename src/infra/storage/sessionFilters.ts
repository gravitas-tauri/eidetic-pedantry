import { mergeEvents, type Event } from '../../core/events'
import { nextTimestamp, type Storage } from '../../core/storage'
import type { Clock } from '../../core/ports/Clock'
import type { IdGenerator } from '../../core/ports/IdGenerator'
import { criteriaKey, normalise, type Selection, type FilterStore, type Preferences } from '../../core/selection/saved'

const key = 'study.filters.v1'

export const sessionFilters: FilterStore = {
  read() {
    const raw = localStorage.getItem(key)
    if (raw === null) return { saved: [] }
    const data: Preferences = JSON.parse(raw)
    if (!Array.isArray(data.saved)) throw new Error('Invalid saved filters')
    for (const item of [...data.saved, ...(data.last !== undefined ? [data.last] : [])]) {
      if (typeof item.name !== 'string' || !item.name.trim()) throw new Error('Invalid filter name')
      item.practice = normalise(item.practice)
    }
    return data
  },
  write(data) {
    localStorage.setItem(key, JSON.stringify(data))
  },
}

function identity(item: Selection) {
  return criteriaKey(item.practice)
}

export function loggedFilters(source: () => { storage: Storage, clock: Clock, ids: IdGenerator } | undefined): FilterStore {
  return {
    ...sessionFilters,
    async update(change) {
      const services = source()
      if (!services) throw new Error('Study unavailable')
      const { storage, clock, ids } = services
      let result: Preferences = { saved: [] }
      let writeLocal = false
      await storage.appendStudyChanges(history => {
        const local = sessionFilters.read()
        const current = new Map<string, Selection>()
        const seen = new Set<string>()
        const changes = history.filter(event => event.type === 'filterSaved' || event.type === 'filterDeleted')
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
        result = change({ last: local.last, saved })
        writeLocal = !!local.saved.length || result.last !== local.last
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
      if (writeLocal) sessionFilters.write({ saved: [], last: result.last })
      return result
    },
  }
}
