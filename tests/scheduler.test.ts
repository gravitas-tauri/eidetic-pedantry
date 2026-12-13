import { describe, expect, it } from 'vitest'
import { createEmptyCard, fsrs, Rating } from 'ts-fsrs'
import type { Grade, SchedulingState } from '../src/core/model'
import { createFsrsScheduler } from '../src/infra/scheduler/fsrs'

const now = '2026-01-01T12:00:00.000Z'
const grades = { again: Rating.Again, hard: Rating.Hard, good: Rating.Good, easy: Rating.Easy } as const

describe('FSRS scheduler', () => {
  it('creates a new state due at the supplied time', () => {
    const scheduler = createFsrsScheduler()
    expect(scheduler.dueDate(scheduler.initialState(now))).toBe(now)
  })

  it.each(Object.entries(grades))('maps %s to the corresponding FSRS rating', (grade, rating) => {
    const scheduler = createFsrsScheduler()
    const initial = scheduler.initialState(now)
    const result = scheduler.review(initial, grade as Grade, now)
    const expected = fsrs({ enable_fuzz: false }).next(createEmptyCard(new Date(now)), new Date(now), rating).card
    expect(scheduler.dueDate(result)).toBe(expected.due.toISOString())
    expect(result.data).toEqual({ ...expected, due: expected.due.toISOString(), last_review: expected.last_review?.toISOString() ?? null })
    expect(initial).toEqual(scheduler.initialState(now))
  })

  it('round-trips persisted state and deterministically replays multiple reviews', () => {
    const scheduler = createFsrsScheduler()
    const replay = () => {
      let state = scheduler.initialState(now)
      for (const grade of ['good', 'easy', 'again', 'hard'] as const) {
        state = JSON.parse(JSON.stringify(state)) as SchedulingState
        state = scheduler.review(state, grade, scheduler.dueDate(state))
      }
      return state
    }
    expect(replay()).toEqual(replay())
  })

  it('rejects invalid input and incompatible or corrupt state', () => {
    const scheduler = createFsrsScheduler()
    const initial = scheduler.initialState(now)
    expect(() => scheduler.initialState('bad')).toThrow()
    expect(() => scheduler.review(initial, 'invalid' as Grade, now)).toThrow()
    expect(() => scheduler.review(initial, 'toString' as Grade, now)).toThrow()
    expect(() => scheduler.dueDate({ scheduler: 'other', data: initial.data })).toThrow()
    expect(() => scheduler.dueDate({ scheduler: initial.scheduler, data: {} })).toThrow()
    const reviewed = scheduler.review(initial, 'good', now)
    expect(() => scheduler.review(reviewed, 'good', '2025-01-01T00:00:00.000Z')).toThrow()
  })
})