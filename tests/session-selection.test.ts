import { describe, expect, it } from 'vitest'
import type { Card } from '../src/core/model'
import { selectSession } from '../src/core/selection'
import type { SelectionCard } from '../src/core/selection'
import { createFsrsScheduler } from '../src/infra/scheduler/fsrs'

const scheduler = createFsrsScheduler()
const now = '2026-02-01T12:00:00.000Z'
const settings = { size: 10, minimumNew: 5 }
const noShuffle = () => 0.999

function item(id: string, isNew: boolean, date = '2025-12-01T12:00:00.000Z'): SelectionCard {
  const card: Card = { id, schemaVersion: 1, noteId: id, deckId: 'default', type: 'recognition', schedulingState: scheduler.initialState(date) }
  if (!isNew) card.schedulingState = scheduler.review(card.schedulingState, 'easy', date)
  return { card, isNew }
}

describe('selectSession', () => {
  it('reserves new places and fills shortages from either group', () => {
    const due = Array.from({ length: 12 }, (_, i) => item(`d${String(i).padStart(2, '0')}`, false))
    const fresh = Array.from({ length: 12 }, (_, i) => item(`n${String(i).padStart(2, '0')}`, true))
    const ids = (cards: SelectionCard[]) => selectSession(cards, scheduler, now, settings, noShuffle).map(card => card.id)
    expect(ids([...due, ...fresh])).toEqual(['n00', 'n01', 'n02', 'n03', 'n04', 'd00', 'd01', 'd02', 'd03', 'd04'])
    expect(ids([...due, ...fresh.slice(0, 3)])).toHaveLength(10)
    expect(ids([...due.slice(0, 3), ...fresh]).filter(id => id.startsWith('n'))).toHaveLength(7)
    expect(ids([...due.slice(0, 2), ...fresh.slice(0, 3)])).toHaveLength(5)
  })

  it('shuffles without changing the selection and excludes future reviewed cards', () => {
    const cards = [item('a', true), item('b', true), item('c', false), item('future', false, '2026-03-01T12:00:00.000Z')]
    const original = structuredClone(cards)
    const ordered = selectSession(cards, scheduler, now, settings, noShuffle).map(card => card.id)
    const shuffled = selectSession(cards, scheduler, now, settings, () => 0).map(card => card.id)
    expect(shuffled).not.toEqual(ordered)
    expect([...shuffled].sort()).toEqual([...ordered].sort())
    expect(shuffled).not.toContain('future')
    expect(cards).toEqual(original)
  })

  it('validates settings, timestamps, IDs and randomness', () => {
    const card = item('a', true)
    expect(() => selectSession([], scheduler, now, { size: 0, minimumNew: 0 }, noShuffle)).toThrow('settings')
    expect(() => selectSession([], scheduler, now, { size: 2, minimumNew: 3 }, noShuffle)).toThrow('settings')
    expect(() => selectSession([], scheduler, 'bad', settings, noShuffle)).toThrow('timestamp')
    expect(() => selectSession([card, card], scheduler, now, settings, noShuffle)).toThrow('duplicate')
    expect(() => selectSession([card, item('b', true)], scheduler, now, settings, () => 1)).toThrow('random')
  })
})