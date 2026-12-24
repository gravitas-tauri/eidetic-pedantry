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
