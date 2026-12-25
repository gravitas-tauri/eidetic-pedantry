import { expect, it, vi } from 'vitest'
import { useSelections } from '../src/app/savedSelections'
import { defaultPractice } from '../src/core/selection/practice'
import type { Preferences } from '../src/core/selection/saved'

it('retries a failed save against the latest list and preserves renamed equivalent selections', () => {
  let data: Preferences = { saved: [] }
  const store = {
    read: () => data,
    write: vi.fn((next: Preferences) => { data = next }),
  }
  const first = useSelections(store)
  const second = useSelections(store)
  const item = { name: 'Travel', practice: { ...defaultPractice(), tags: ['work', 'travel'] } }
  store.write.mockImplementationOnce(() => { throw new Error('full') })
  first.remember(item, true)
  expect(first.problem.value).toContain('Could not save')
  expect(data.saved).toEqual([])
  second.remember({ name: 'All', practice: defaultPractice() }, true)
  first.retry()
  expect(first.problem.value).toBe('')
  expect(data.saved.map(entry => entry.name)).toEqual(['All', 'Travel'])
  first.rename(item, 'Business trips')
  second.remember({ ...item, practice: { ...item.practice, tags: ['travel', 'work'], cases: ['dat'] } }, true)
  expect(data.saved.map(entry => entry.name)).toEqual(['All', 'Business trips'])
  expect(data.last?.name).toBe('Business trips')
})

it('remembers a session without retrying a failed deletion', async () => {
  const item = { name: 'Travel', practice: defaultPractice() }
  let data: Preferences = { saved: [item] }
  const store = {
    read: () => data,
    write: vi.fn((next: Preferences) => { data = next }),
  }
  const selections = useSelections(store)
  store.write.mockImplementationOnce(() => { throw new Error('full') })
  await selections.replace(item)
  selections.remember(item, false)
  expect(data.saved).toEqual([item])
  expect(data.last).toEqual(item)
  expect(selections.problem.value).toContain('Could not save')
  await selections.retry()
  expect(data.saved).toEqual([])
  expect(data.last).toEqual(item)
})

it('retries a failed filter save without rewinding Repeat to an older session', async () => {
  let data: Preferences = { saved: [] }
  const update = vi.fn(async (change: (current: Preferences) => Preferences) => {
    data = change(data)
    return data
  })
  const selections = useSelections({ read: () => data, write: vi.fn(), update })
  await selections.retry()
  const first = { name: 'Reading', practice: defaultPractice() }
  const latest = { name: 'Travel', practice: { ...defaultPractice(), tags: ['travel'] } }
  update.mockRejectedValueOnce(new Error('busy'))
  selections.remember(first, true)
  await vi.waitFor(() => expect(selections.problem.value).toContain('Could not save'))
  selections.remember(latest, false)
  await vi.waitFor(() => expect(data.last).toEqual(latest))
  await selections.retry()
  expect(data.saved).toEqual([first])
  expect(data.last).toEqual(latest)
})
