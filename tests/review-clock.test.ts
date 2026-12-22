import { describe, expect, it } from 'vitest'
import { mergeEvents, reduceEvents } from '../src/core/events'
import type { Event } from '../src/core/events'
import type { Grade } from '../src/core/model'
import { planRestore } from '../src/core/restore'
import { createFsrsScheduler } from '../src/infra/scheduler/fsrs'
import { readJsonBackup, writeJsonBackup } from '../src/infra/importExport/json'
import { createMemoryStorage } from '../src/infra/storage/memory'
import { gradeCard, loadStudySnapshot } from '../src/modules/study'
import { makeDeckEvent, makeNoteEvents, makeReview } from './fixtures'

const scheduler = createFsrsScheduler()
const at = (time: string) => `2026-03-01T${time}:00.000Z`
const note = (id: string, time: string) => makeNoteEvents({ note: { id }, card: { id }, noteEventId: `1-${id}`, cardEventId: `2-${id}`, timestamp: at(time) })
/** A review graded at `actual` and placed in history at `ordered`. */
const review = (id: string, cardId: string, actual: string, ordered = actual, grade: Grade = 'good'): Event =>
  ({ id, schemaVersion: 2, parentIds: [], timestamp: at(ordered), type: 'cardReviewed', review: makeReview({ id, cardId, timestamp: at(actual), grade }) })
const replayed = (events: readonly Event[], id = 'a') => reduceEvents(events, scheduler).cards.find(card => card.id === id)!.schedulingState
/** The schedule from grading a card added at `added`, without storage or replay. */
const direct = (added: string, ...reviews: [time: string, grade?: Grade][]) =>
  reviews.reduce((state, [time, grade = 'good']) => scheduler.review(state, grade, at(time)), scheduler.initialState(at(added)))

async function device(events: Event[], time: string) {
  const storage = createMemoryStorage(scheduler)
  await storage.appendEvents(events)
  let id = 0
  const services = { storage, scheduler, clock: { now: () => at(time) }, ids: { generate: () => `new-${++id}` } }
  return { storage, services, setClock: (next: string) => { services.clock.now = () => at(next) } }
}

describe('grading after the clock moves back', () => {
  it('is not blocked by a later event for another card (J2, scenario 4)', async () => {
    const events = [makeDeckEvent(), ...note('a', '10:00'), ...note('b', '12:00'), review('rb', 'b', '12:05')]
    const { storage, services } = await device(events, '11:06')
    await gradeCard('a', 'good', services)
    const saved = await storage.readEvents()
    expect(saved.slice(0, -1)).toEqual(events)
    expect(saved[saved.length - 1]).toMatchObject({ timestamp: at('11:06'), review: { timestamp: at('11:06') } })
    expect(replayed(saved)).toEqual(direct('10:00', ['11:06']))
    expect(replayed(saved, 'b')).toEqual(replayed(events, 'b'))
  })

  it('keeps the actual time when the card was added later, and replays (J2, scenario 5)', async () => {
    const { storage, services, setClock } = await device([makeDeckEvent(), ...note('a', '11:30')], '11:06')
    await gradeCard('a', 'good', services)
    const first = (await storage.readEvents()).slice(-1)[0]
    expect(first).toMatchObject({ timestamp: '2026-03-01T11:30:00.001Z', review: { timestamp: at('11:06') } })
    expect(scheduler.dueDate(replayed(await storage.readEvents()))).toBe(at('11:16'))
    expect(await loadStudySnapshot(services)).toMatchObject({ dueNow: 0, nextDue: at('11:16') })

    // A later grade follows the first in history, although its actual time is earlier than the card's addition.
    setClock('11:20')
    await gradeCard('a', 'good', services)
    const events = await storage.readEvents()
    expect(events[events.length - 1]).toMatchObject({ timestamp: '2026-03-01T11:30:00.002Z', review: { timestamp: at('11:20') } })
    expect(replayed(events)).toEqual(direct('11:30', ['11:06'], ['11:20']))
    const backup = readJsonBackup(writeJsonBackup(events, {}))
    expect(replayed(backup.events)).toEqual(replayed(events))
  })

  it('refuses a grade before the card\'s own last review and writes nothing (E2, scenario 6)', async () => {
    const events = [makeDeckEvent(), ...note('a', '10:00'), ...note('b', '10:00'), review('r', 'a', '12:00')]
    const { storage, services, setClock } = await device(events, '11:06')
    await expect(gradeCard('a', 'good', services)).rejects.toThrow('Review precedes the card\'s last review')
    expect(await storage.readEvents()).toEqual(events)
    await gradeCard('b', 'good', services)
    expect(await storage.readEvents()).toHaveLength(events.length + 1)

    setClock('12:00')
    await gradeCard('a', 'good', services)
    expect(replayed(await storage.readEvents())).toEqual(direct('10:00', ['12:00'], ['12:00']))
  })

  it('ignores an undone review when checking the clock', async () => {
    const events: Event[] = [makeDeckEvent(), ...note('a', '10:00'), review('r', 'a', '12:00'),
      { id: 'u', schemaVersion: 2, parentIds: [], timestamp: at('12:01'), reportedAt: at('12:01'), type: 'reviewUndone', reviewEventId: 'r' }]
    const { storage, services } = await device(events, '11:06')
    await gradeCard('a', 'good', services)
    expect(replayed(await storage.readEvents())).toEqual(direct('10:00', ['11:06']))
  })
})

describe('reviews from two devices', () => {
  const shared = [makeDeckEvent(), ...note('a', '12:00')]

  it('applies them by actual time in either merge order (scenario 7)', () => {
    const early = [makeDeckEvent(), ...note('a', '08:00')]
    const one = [...early, review('z', 'a', '09:00', '12:00', 'hard')]
    const two = [...early, review('y', 'a', '10:00')]
    const expected = direct('08:00', ['09:00', 'hard'], ['10:00'])
    for (const merged of [mergeEvents(one, two), mergeEvents(two, one)]) {
      expect(replayed(merged)).toEqual(expected)
      expect(reduceEvents(merged, scheduler).reviews.map(item => item.id)).toEqual(['z', 'y'])
    }
  })

  it('restores such a backup (scenario 7)', async () => {
    // The places in history are the reverse of the actual times.
    const here = [...shared, review('here', 'a', '09:00', '12:02', 'hard')]
    const backup = [...shared, review('there', 'a', '10:00', '12:01')]
    const { storage } = await device(here, '13:00')
    const plan = planRestore({ events: await storage.readEvents(), settings: {} }, { events: backup, settings: {} }, scheduler)
    expect(plan).toMatchObject({ ok: true })
    expect(replayed(mergeEvents(here, backup))).toEqual(direct('12:00', ['09:00', 'hard'], ['10:00']))
  })

  it('breaks ties by event ID', () => {
    const events = [...shared, review('b', 'a', '13:00', '13:00', 'good'), review('a', 'a', '13:00', '13:01', 'again')]
    expect(replayed(events)).toEqual(direct('12:00', ['13:00', 'again'], ['13:00', 'good']))
  })

  it('still rejects a review placed before its card, and one with a time after its place', () => {
    expect(() => reduceEvents([...shared, review('r', 'a', '09:00')], scheduler)).toThrow('Invalid card review')
    expect(() => reduceEvents([...shared, review('r', 'a', '14:00', '13:00')], scheduler)).toThrow('Invalid event metadata')
  })
})
