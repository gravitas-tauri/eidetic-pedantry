import { createEmptyCard, fsrs, Rating, State } from 'ts-fsrs'
import type { Card as FsrsCard } from 'ts-fsrs'
import type { Grade, JsonValue, SchedulingState } from '../../core/model'
import type { Scheduler } from '../../core/scheduler'

const ratings: Record<Grade, Rating.Again | Rating.Hard | Rating.Good | Rating.Easy> = {
  again: Rating.Again,
  hard: Rating.Hard,
  good: Rating.Good,
  easy: Rating.Easy,
}

function date(value: unknown): Date {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(value)) {
    throw new Error('Expected an ISO UTC timestamp')
  }
  const result = new Date(value)
  if (!Number.isFinite(result.getTime()) || result.toISOString() !== value) throw new Error('Invalid timestamp')
  return result
}

function encode(card: FsrsCard): SchedulingState {
  return {
    scheduler: 'fsrs-6/v1',
    data: {
      ...card,
      due: card.due.toISOString(),
      last_review: card.last_review?.toISOString() ?? null,
    },
  }
}

function decode(state: SchedulingState): FsrsCard {
  if (state.scheduler !== 'fsrs-6/v1' || !state.data || typeof state.data !== 'object' || Array.isArray(state.data)) {
    throw new Error('Invalid or incompatible FSRS state')
  }
  const data = state.data as { readonly [key: string]: JsonValue }
  const numeric = ['stability', 'difficulty', 'elapsed_days', 'scheduled_days', 'learning_steps', 'reps', 'lapses', 'state'] as const
  for (const key of numeric) {
    if (typeof data[key] !== 'number' || !Number.isFinite(data[key]) || data[key] < 0) throw new Error(`Invalid FSRS ${key}`)
  }
  for (const key of ['elapsed_days', 'scheduled_days', 'learning_steps', 'reps', 'lapses', 'state'] as const) {
    if (!Number.isInteger(data[key])) throw new Error(`Invalid FSRS ${key}`)
  }
  if ((data.state as number) > State.Relearning || (data.difficulty as number) > 10 || (data.lapses as number) > (data.reps as number)) {
    throw new Error('Invalid FSRS state values')
  }
  return {
    due: date(data.due),
    stability: data.stability as number,
    difficulty: data.difficulty as number,
    elapsed_days: data.elapsed_days as number,
    scheduled_days: data.scheduled_days as number,
    learning_steps: data.learning_steps as number,
    reps: data.reps as number,
    lapses: data.lapses as number,
    state: data.state as State,
    last_review: data.last_review === null ? undefined : date(data.last_review),
  }
}

/**
 * FSRS estimates memory from the accumulated card state and each review's
 * rating and elapsed time, then calculates the next due date. Its versioned
 * state includes the due date, last review, stability, difficulty and review
 * counters. It is a scheduling summary, not an append-only review log.
 *
 * Uses ts-fsrs defaults with fuzz disabled; see docs/specs/scheduling/implementation.md#scheduler-contract before
 * changing the library, parameters or serialized state format.
 */
export function createFsrsScheduler(): Scheduler {
  const engine = fsrs({ enable_fuzz: false })
  return {
    initialState(now) {
      return encode(createEmptyCard(date(now)))
    },
    review(state, grade, now) {
      const card = decode(state)
      const reviewedAt = date(now)
      if (card.last_review && reviewedAt < card.last_review) throw new Error('Review precedes previous review')
      if (!Object.prototype.hasOwnProperty.call(ratings, grade)) throw new Error('Invalid grade')
      const rating = ratings[grade]
      return encode(engine.next(card, reviewedAt, rating).card)
    },
    dueDate(state) {
      return decode(state).due.toISOString()
    },
  }
}