import { describe, expect, it } from 'vitest'
import type { Card } from '../src/core/model'
import { buildQueue, DAILY_NEW_LIMIT, DAILY_REVIEW_LIMIT } from '../src/core/selection'
import type { SelectionCard } from '../src/core/selection'
import { createFsrsScheduler } from '../src/infra/scheduler/fsrs'

const scheduler = createFsrsScheduler()
const time = (day: number) => `2026-01-${String(day).padStart(2, '0')}T12:00:00.000Z`
const usage = { newCards: 0, reviews: 0 }
function item(id: string, isNew: boolean, day = 1): SelectionCard {
  const card: Card = { id, schemaVersion: 1, noteId: id, deckId: 'default', type: 'recognition', schedulingState: scheduler.initialState(time(day)) }
  if (!isNew) card.schedulingState = scheduler.review(card.schedulingState, 'easy', time(day))
  return { card, isNew }
}

describe('buildQueue', () => {
  it('orders reviewed cards by due date before new cards, and ignores future cards', () => {
    const cards = [item('new', true), item('b', false), item('future', true, 30), item('a', false), item('older', false)]
    cards[4]!.card.schedulingState = scheduler.review(scheduler.initialState('2025-12-01T12:00:00.000Z'), 'easy', '2025-12-01T12:00:00.000Z')
    const before = structuredClone(cards)
    expect(buildQueue(cards, scheduler, time(20), usage).map(card => card.id)).toEqual(['older', 'a', 'b', 'new'])
    expect(cards).toEqual(before)
    expect(buildQueue([...cards].reverse(), scheduler, time(20), usage).map(card => card.id)).toEqual(['older', 'a', 'b', 'new'])
  })

  it('includes cards exactly due now and handles empty queues', () => {
    expect(buildQueue([item('now', true, 2)], scheduler, time(2), usage).map(card => card.id)).toEqual(['now'])
    expect(buildQueue([], scheduler, time(2), usage)).toEqual([])
    expect(buildQueue([item('future', true, 3)], scheduler, time(2), usage)).toEqual([])
  })

  it('applies independent daily caps including earlier sessions', () => {
    const cards = [...Array.from({ length: 105 }, (_, i) => item(`r${i}`, false)), ...Array.from({ length: 15 }, (_, i) => item(`n${i}`, true))]
    const all = buildQueue(cards, scheduler, time(20), usage)
    expect(all).toHaveLength(DAILY_REVIEW_LIMIT + DAILY_NEW_LIMIT)
    expect(all.slice(0, DAILY_REVIEW_LIMIT).every(card => card.id.startsWith('r'))).toBe(true)
    expect(all.slice(DAILY_REVIEW_LIMIT).every(card => card.id.startsWith('n'))).toBe(true)
    expect(buildQueue(cards, scheduler, time(20), { reviews: 99, newCards: 8 })).toHaveLength(3)
    expect(buildQueue(cards, scheduler, time(20), { reviews: 110, newCards: 10 })).toEqual([])
  })

  it('rejects invalid usage, timestamps, duplicate IDs and incompatible states', () => {
    const card = item('one', true)
    expect(() => buildQueue([], scheduler, 'bad', usage)).toThrow('timestamp')
    expect(() => buildQueue([], scheduler, time(1), { ...usage, reviews: -1 })).toThrow('usage')
    expect(() => buildQueue([], scheduler, time(1), { ...usage, newCards: 0.5 })).toThrow('usage')
    expect(() => buildQueue([card, card], scheduler, time(1), usage)).toThrow('duplicate')
    expect(() => buildQueue([{ ...card, card: { ...card.card, schedulingState: { scheduler: 'unknown', data: null } } }], scheduler, time(1), usage)).toThrow()
  })
})