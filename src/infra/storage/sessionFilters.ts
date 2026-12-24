import { normalise, type FilterStore, type Preferences } from '../../core/selection/saved'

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
