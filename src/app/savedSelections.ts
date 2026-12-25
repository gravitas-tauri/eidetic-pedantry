import { ref } from 'vue'
import { same, type FilterStore, type Preferences, type Selection } from '../core/selection/saved'

type Change = (current: Preferences) => Preferences

export function useSelections(store: FilterStore) {
  const preferences = ref<Preferences>({ saved: [] })
  const problem = ref('')
  const pending: Change[] = []

  const message = ref('')
  // Reapply pending edits to the latest saved list, including filters saved in another tab.
  let active: Promise<boolean> | undefined
  function retry(): Promise<boolean> {
    if (!store.update) return applyChanges()
    if (active) return active.then(ok => ok && pending.length ? retry() : ok)
    active = applyChanges().finally(() => { active = undefined })
    return active
  }

  async function applyChanges() {
    const changes = pending.splice(0)
    try {
      const apply = (data: Preferences) => changes.reduce((value, change) => change(value), data)
      const next = store.update ? await store.update(apply) : apply(store.read())
      if (changes.length && !store.update) store.write(next)
      preferences.value = next
      problem.value = ''
      return true
    } catch {
      pending.unshift(...changes)
      problem.value = pending.length ? 'Could not save session filters.' : 'Could not read session filters.'
      return false
    }
  }

  function replace(original?: Selection, draft?: Selection) {
    message.value = ''
    pending.push(({ saved, last }) => {
      const rest = original ? saved.filter(item => !same(item.practice, original.practice)) : saved
      if (!draft) return { saved: rest, last }
      const match = rest.find(item => same(item.practice, draft.practice))
      message.value = match ? 'A filter with these settings already exists. Using “' + match.name + '”.' : ''
      return { saved: match ? rest : [...rest, draft], last }
    })
    return retry()
  }

  function cancelPending() {
    pending.length = 0
    problem.value = ''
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
    return retry()
  }

  try {
    preferences.value.last = store.read().last
  } catch {
    // The initial read below also handles retry and error reporting.
  }
  void retry()
  return { preferences, problem, remember, rename, retry, replace, message, cancelPending }
}
