import { ref } from 'vue'
import { same, type FilterStore, type Preferences, type Selection } from '../core/selection/saved'

type Change = (current: Preferences) => Preferences

export function useSelections(store: FilterStore) {
  const preferences = ref<Preferences>({ saved: [] })
  const problem = ref('')
  const pending: Change[] = []

  // Reapply pending edits to the latest saved list, including filters saved in another tab.
  function retry() {
    try {
      const latest = store.read()
      const next = pending.reduce((data, change) => change(data), latest)
      if (pending.length) store.write(next)
      preferences.value = next
      pending.length = 0
      problem.value = ''
    } catch {
      problem.value = pending.length ? 'Could not save session filters.' : 'Could not read session filters.'
    }
  }

  function remember(item: Selection, save: boolean) {
    pending.push(({ saved }) => {
      const existing = saved.find(entry => same(entry.practice, item.practice))
      return { last: existing ?? item, saved: save && !existing ? [...saved, item] : saved }
    })
    retry()
  }

  function rename(item: Selection, name: string) {
    if (!name.trim()) return
    const replace = (entry: Selection) => same(entry.practice, item.practice) ? { ...item, name: name.trim() } : entry
    pending.push(({ last, saved }) => ({ last: last && replace(last), saved: saved.map(replace) }))
    retry()
  }

  retry()
  return { preferences, problem, remember, rename, retry }
}
