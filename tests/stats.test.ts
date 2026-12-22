import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type { Event } from '../src/core/events'
import type { Grade } from '../src/core/model'
import type { SelectionCard } from '../src/core/selection'
import { calculateStats } from '../src/core/stats'
import { createFsrsScheduler } from '../src/infra/scheduler/fsrs'
import { loadStats } from '../src/modules/stats/load'
import type { StudyServices } from '../src/modules/study'
import { makeCard, makeDeckEvent, makeNoteEvents, makeReview } from './fixtures'

const HOUR = 3_600_000
const DAY = 24 * HOUR
const now = '2026-12-22T14:00:00.000Z'
const at = (offset: number, from = now) => new Date(Date.parse(from) + offset).toISOString()

/** A card whose stubbed due date is its scheduling state. */
const card = (id: string, due = now): SelectionCard => ({ card: { ...makeCard({ id }), schedulingState: { scheduler: 'test', data: due } }, isNew: false })
const scheduler = { dueDate: (state: { data: unknown }) => state.data as string }
const review = (offset: number, grade: Grade = 'good', cardId = 'c') => makeReview({ cardId, grade, timestamp: at(offset) })
const dayEnds = Array.from({ length: 7 }, (_, i) => at(i * DAY, '2026-12-23T00:00:00.000Z'))
const stats = (cards: SelectionCard[], reviews: ReturnType<typeof review>[]) => calculateStats(cards, reviews, scheduler, now, dayEnds)

describe('retention', () => {
  const measured = (...reviews: ReturnType<typeof review>[]) => stats([card('c')], reviews).retention

  it('leaves out first reviews and gaps under 24 hours', () => {
    expect(measured(review(-3 * DAY))).toEqual({ remembered: 0, measured: 0 })
    expect(measured(review(-3 * DAY), review(-2 * DAY))).toEqual({ remembered: 1, measured: 1 })
    expect(measured(review(-3 * DAY), review(-2 * DAY - 1))).toEqual({ remembered: 0, measured: 0 })
  })

  it('measures the gap from the previous review, even one that was not measured itself', () => {
    expect(measured(review(-3 * DAY), review(-2 * DAY - HOUR), review(-2 * DAY))).toEqual({ remembered: 0, measured: 0 })
  })

  it('counts only Again as forgotten', () => {
    expect(measured(review(-9 * DAY), review(-7 * DAY, 'again'), review(-5 * DAY, 'hard'), review(-3 * DAY), review(-DAY, 'easy')))
      .toEqual({ remembered: 3, measured: 4 })
  })

  it('covers exactly the last 30 days up to now', () => {
    expect(measured(review(-40 * DAY), review(-30 * DAY)).measured).toBe(1)
    expect(measured(review(-40 * DAY), review(-30 * DAY - 1)).measured).toBe(0)
    expect(measured(review(-3 * DAY), review(0)).measured).toBe(1)
    expect(measured(review(-3 * DAY), review(1)).measured).toBe(0)
  })

  it('keeps cards apart and ignores cards that are not included', () => {
    expect(measured(review(-3 * DAY), review(-DAY, 'good', 'other'))).toEqual({ remembered: 0, measured: 0 })
    expect(measured(review(-3 * DAY, 'good', 'gone'), review(-DAY, 'good', 'gone'))).toEqual({ remembered: 0, measured: 0 })
  })
})

describe('maturity', () => {
  it('separates new, learning and mature at an interval of 21 days', () => {
    const reviewedAt = -50 * DAY
    const cards = [card('new'), card('under', at(reviewedAt + 21 * DAY - 1)), card('exact', at(reviewedAt + 21 * DAY))]
    // Both reviewed cards are overdue, which does not change their interval.
    expect(stats(cards, [review(reviewedAt, 'good', 'under'), review(reviewedAt, 'good', 'exact')]).maturity)
      .toEqual({ newCards: 1, learning: 1, mature: 1 })
  })
})

describe('forecast', () => {
  it('puts each reviewed card in one day, with overdue cards today', () => {
    const due = [at(-10 * DAY), '2026-12-22T23:59:59.999Z', '2026-12-23T00:00:00.000Z', '2026-12-28T23:59:59.999Z', '2026-12-29T00:00:00.000Z']
    const cards = due.map((date, i) => card(`c${i}`, date))
    const result = stats([...cards, card('new')], cards.map(item => review(-20 * DAY, 'good', item.card.id)))
    expect(result.forecast).toEqual({ days: [2, 1, 0, 0, 0, 0, 1], later: 1 })
  })
})

describe('replayed history', () => {
  const start = '2026-10-01T12:00:00.000Z'
  const fsrs = createFsrsScheduler()
  const noteEvents = (id: string): Event[] => makeNoteEvents({ note: { id }, card: { id }, noteEventId: `1-${id}`, cardEventId: `2-${id}`, timestamp: start })
  const reviewed = (id: string, cardId: string, timestamp: string, grade: Grade = 'good'): Event =>
    ({ id, schemaVersion: 1, timestamp, type: 'cardReviewed', review: makeReview({ id, cardId, timestamp, grade }) })
  const load = (events: Event[], time = now) => loadStats({
    clock: { now: () => time }, scheduler: fsrs,
    storage: { readEvents: async () => events, readSettings: async () => ({}) },
  } as unknown as StudyServices)
  /** Good at each due date: intervals of 10 minutes, then 2, 11 and 46 days. */
  const matured = (id: string) => [0, 10 * 60_000, 2 * DAY + 10 * 60_000, 13 * DAY + 10 * 60_000]
    .map((offset, i) => reviewed(`r${i}-${id}`, id, at(offset, start)))

  it('returns a lapsed mature card to learning', async () => {
    const events = [makeDeckEvent(), ...noteEvents('a'), ...matured('a')]
    expect((await load(events)).stats.maturity).toEqual({ newCards: 0, learning: 0, mature: 1 })
    expect((await load([...events, reviewed('s', 'a', '2026-12-20T12:00:00.000Z', 'again')])).stats)
      .toMatchObject({ maturity: { learning: 1, mature: 0 }, retention: { remembered: 0, measured: 1 } })
  })

  it('ignores undone reviews and reviews of deleted cards', async () => {
    const undone: Event[] = [reviewed('r', 'a', '2026-12-20T12:00:00.000Z'), { id: 'u', schemaVersion: 1, timestamp: '2026-12-20T12:01:00.000Z', type: 'reviewUndone', reviewEventId: 'r' }]
    const deleted: Event[] = [reviewed('x', 'b', '2026-12-18T12:00:00.000Z'), reviewed('y', 'b', '2026-12-20T12:00:00.000Z'), { id: 'z', schemaVersion: 1, timestamp: '2026-12-21T12:00:00.000Z', type: 'noteDeleted', noteId: 'b' }]
    expect((await load([makeDeckEvent(), ...noteEvents('a'), ...noteEvents('b'), ...undone, ...deleted])).stats).toEqual({
      retention: { remembered: 0, measured: 0 }, maturity: { newCards: 1, learning: 0, mature: 0 }, forecast: { days: [0, 0, 0, 0, 0, 0, 0], later: 0 },
    })
  })

  describe('in a time zone with clock changes', () => {
    const zone = process.env.TZ
    beforeEach(() => { process.env.TZ = 'Europe/London' })
    afterEach(() => { if (zone === undefined) delete process.env.TZ; else process.env.TZ = zone })

    it('labels days in the current zone after the device moves', async () => {
      const labels = async (zone: string) => {
        process.env.TZ = zone
        return (await load([makeDeckEvent()], '2026-12-22T08:00:00.000Z')).dayLabels[2]
      }
      expect(await labels('UTC')).toBe('Thu 24 Dec')
      // UTC+14: a formatter kept from any zone further west would show the day before.
      expect(await labels('Pacific/Kiritimati')).toBe('Thu 24 Dec')
    })

    // The clocks go forward on 29 March 2026 and back on 25 October 2026. London is UTC+1 in between.
    it.each([
      ['2026-03-28T12:00:00.000Z', ['2026-03-29T00:00:00.000Z', '2026-03-29T23:00:00.000Z'], 'Mon 30 Mar'],
      ['2026-10-24T12:00:00.000Z', ['2026-10-24T23:00:00.000Z', '2026-10-26T00:00:00.000Z'], 'Mon 26 Oct'],
    ])('uses local midnights around %s', async (time, [tomorrow, dayAfter], label) => {
      const dues = [at(-1, tomorrow), tomorrow!, at(-1, dayAfter), dayAfter!]
      // Addition times are unique, so the stub scheduler can tell cards apart.
      const addedAt = dues.map((_, i) => at(i, '2026-01-01T00:00:00.000Z'))
      const events = [makeDeckEvent(), ...addedAt.flatMap((timestamp, i) => [
        ...makeNoteEvents({ note: { id: `n${i}` }, card: { id: `n${i}` }, noteEventId: `1-${i}`, cardEventId: `2-${i}`, timestamp }),
        reviewed(`r${i}`, `n${i}`, '2026-01-02T00:00:00.000Z'),
      ])]
      const report = await loadStats({
        clock: { now: () => time },
        scheduler: { ...scheduler, initialState: (added: string) => ({ scheduler: 'test', data: dues[addedAt.indexOf(added)]! }), review: (state: unknown) => state },
        storage: { readEvents: async () => events, readSettings: async () => ({}) },
      } as unknown as StudyServices)
      expect(report.stats.forecast).toEqual({ days: [1, 2, 1, 0, 0, 0, 0], later: 0 })
      expect(report.dayLabels.slice(0, 3)).toEqual(['Today', 'Tomorrow', label])
    })
  })
})
