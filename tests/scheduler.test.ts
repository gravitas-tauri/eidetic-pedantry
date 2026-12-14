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

  it('preserves the fsrs-6/v1 replay contract for fixed reviews', () => {
    const scheduler = createFsrsScheduler()
    const initial: SchedulingState = {
      scheduler: 'fsrs-6/v1',
      data: { due: now, stability: 0, difficulty: 0, elapsed_days: 0, scheduled_days: 0, reps: 0, lapses: 0, learning_steps: 0, state: 0, last_review: null },
    }
    const reviews: { grade: Grade, timestamp: string, expected: SchedulingState }[] = [
      {
        grade: 'good', timestamp: '2026-01-01T12:00:00.000Z',
        expected: { scheduler: 'fsrs-6/v1', data: { due: '2026-01-01T12:10:00.000Z', stability: 2.3065, difficulty: 2.11810397, elapsed_days: 0, scheduled_days: 0, reps: 1, lapses: 0, learning_steps: 1, state: 1, last_review: '2026-01-01T12:00:00.000Z' } },
      },
      {
        grade: 'easy', timestamp: '2026-01-03T12:00:00.000Z',
        expected: { scheduler: 'fsrs-6/v1', data: { due: '2026-01-22T12:00:00.000Z', stability: 18.52175344, difficulty: 1, elapsed_days: 2, scheduled_days: 19, reps: 2, lapses: 0, learning_steps: 0, state: 2, last_review: '2026-01-03T12:00:00.000Z' } },
      },
      {
        grade: 'again', timestamp: '2026-02-20T12:00:00.000Z',
        expected: { scheduler: 'fsrs-6/v1', data: { due: '2026-02-20T12:10:00.000Z', stability: 2.35224127, difficulty: 7.02698957, elapsed_days: 48, scheduled_days: 0, reps: 3, lapses: 1, learning_steps: 0, state: 3, last_review: '2026-02-20T12:00:00.000Z' } },
      },
      {
        grade: 'hard', timestamp: '2026-02-20T12:10:00.000Z',
        expected: { scheduler: 'fsrs-6/v1', data: { due: '2026-02-20T12:25:00.000Z', stability: 2.35224127, difficulty: 8.01160551, elapsed_days: 0, scheduled_days: 0, reps: 4, lapses: 1, learning_steps: 0, state: 3, last_review: '2026-02-20T12:10:00.000Z' } },
      },
    ]

    let state = scheduler.initialState(now)
    expect(state).toEqual(initial)
    for (const review of reviews) {
      state = JSON.parse(JSON.stringify(state)) as SchedulingState
      state = scheduler.review(state, review.grade, review.timestamp)
      expect(state).toEqual(review.expected)
      expect(scheduler.dueDate(state)).toBe((review.expected.data as { due: string }).due)
    }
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