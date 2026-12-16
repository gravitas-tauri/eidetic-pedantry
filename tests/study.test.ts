import { describe, expect, it, vi } from 'vitest'
import type { Event } from '../src/core/events'
import type { Card, SchedulingState } from '../src/core/model'
import type { Scheduler } from '../src/core/scheduler'
import { createMemoryStorage } from '../src/infra/storage/memory'
import { gradeCard, startSession } from '../src/modules/study'

const now = '2026-01-02T12:00:00.000Z'
const earlier = '2026-01-01T12:00:00.000Z'
const initial: SchedulingState = { scheduler: 'test', data: null }
const scheduler: Scheduler = {
  initialState: () => initial,
  review: state => state,
  dueDate: () => earlier,
}

function setup(events: Event[], time = now) {
  const storage = createMemoryStorage(scheduler)
  storage.readEvents = vi.fn(async () => events)
  return { storage, scheduler, clock: { now: vi.fn(() => time) }, ids: { generate: () => 'unused' } }
}

function cardEvents(id: string): Event[] {
  const card: Card = { id, schemaVersion: 1, noteId: id, deckId: 'default', type: 'recognition', schedulingState: initial }
  return [
    { id: `a-${id}`, schemaVersion: 1, timestamp: '2025-12-01T00:00:00.000Z', type: 'noteAdded', note: { id, schemaVersion: 1, front: id, back: id, languageCode: 'fr', tags: [] } },
    { id: `b-${id}`, schemaVersion: 1, timestamp: '2025-12-01T00:00:01.000Z', type: 'cardAdded', card },
  ]
}

function review(cardId: string, id: string, timestamp: string): Event {
  return { id, schemaVersion: 1, timestamp, type: 'cardReviewed', review: { id, schemaVersion: 1, cardId, timestamp, grade: 'good', stateBefore: initial, stateAfter: initial } }
}

function undo(id: string, target: string): Event {
  return { id, schemaVersion: 1, timestamp: now, type: 'reviewUndone', reviewEventId: target }
}

describe('startSession', () => {
  it('uses one snapshot, sorts and deduplicates events, and orders previously reviewed cards first', async () => {
    const r = review('z', 'review', earlier)
    const services = setup([...cardEvents('a'), ...cardEvents('z'), r, r].reverse())
    expect((await startSession(services)).map(card => card.id)).toEqual(['z', 'a'])
    expect(services.storage.readEvents).toHaveBeenCalledOnce()
    expect(services.clock.now).toHaveBeenCalledOnce()
  })

  it('counts first and repeated reviews separately, including deleted cards and prior days', async () => {
    const events = [...cardEvents('deleted'), review('deleted', 'old', earlier)]
    for (let i = 0; i < 99; i++) events.push(review('deleted', `r${i}`, '2026-01-02T10:00:00.000Z'))
    events.push({ id: 'delete', schemaVersion: 1, timestamp: '2026-01-02T11:00:00.000Z', type: 'noteDeleted', noteId: 'deleted' })
    for (let i = 0; i < 12; i++) events.push(...cardEvents(`new${i}`))
    events.push(...cardEvents('reviewed'), review('reviewed', 'prior', earlier))
    const queue = await startSession(setup(events))
    expect(queue.filter(card => card.id === 'reviewed')).toHaveLength(1)
    expect(queue.filter(card => card.id.startsWith('new'))).toHaveLength(10)
    events.push(review('reviewed', 'today', '2026-01-02T10:00:00.000Z'))
    expect((await startSession(setup(events))).some(card => card.id === 'reviewed')).toBe(false)
  })

  it('reclassifies after undo and ignores future reviews for usage', async () => {
    const events = [...cardEvents('x'), review('x', 'first', earlier), review('x', 'second', '2026-01-02T10:00:00.000Z'), undo('undo', 'first')]
    for (let i = 0; i < 10; i++) events.push(...cardEvents(`n${i}`))
    expect((await startSession(setup(events))).filter(card => card.id.startsWith('n'))).toHaveLength(9)
    events.push(undo('undo2', 'second'), review('x', 'future', '2026-01-02T13:00:00.000Z'))
    expect((await startSession(setup(events))).map(card => card.id)).toHaveLength(10)
  })

  it('counts first reviews of deleted cards against the new-card limit', async () => {
    const events = [...cardEvents('deleted'), review('deleted', 'first', '2026-01-02T10:00:00.000Z'),
      { id: 'delete', schemaVersion: 1 as const, timestamp: '2026-01-02T11:00:00.000Z', type: 'noteDeleted' as const, noteId: 'deleted' }]
    for (let i = 0; i < 10; i++) events.push(...cardEvents(`n${i}`))
    expect(await startSession(setup(events))).toHaveLength(9)
  })

  it('uses local calendar boundaries rather than UTC dates', async () => {
    const previousTZ = process.env.TZ
    process.env.TZ = 'America/Los_Angeles'
    try {
      const events = [...cardEvents('x'), review('x', 'r', '2026-01-02T07:59:59.999Z')]
      for (let i = 0; i < 10; i++) events.push(...cardEvents(`n${i}`))
      expect((await startSession(setup(events, '2026-01-02T08:00:00.000Z'))).filter(card => card.id.startsWith('n'))).toHaveLength(10)
      events.push(review('x', 'r2', '2026-01-02T08:00:00.000Z'))
      expect((await startSession(setup(events, '2026-01-02T08:00:00.000Z'))).filter(card => card.id.startsWith('n'))).toHaveLength(10)
      events.push(...cardEvents('y'), review('y', 'r3', '2026-01-02T08:00:00.000Z'))
      expect((await startSession(setup(events, '2026-01-02T08:00:00.000Z'))).filter(card => card.id.startsWith('n'))).toHaveLength(9)
    } finally {
      if (previousTZ === undefined) delete process.env.TZ
      else process.env.TZ = previousTZ
    }
  })

  it('propagates clock, storage, event and scheduler failures', async () => {
    await expect(startSession(setup([], 'invalid'))).rejects.toThrow('Invalid current timestamp')
    const services = setup([])
    services.storage.readEvents = vi.fn().mockRejectedValue(new Error('storage failed'))
    await expect(startSession(services)).rejects.toThrow('storage failed')
    const event = cardEvents('x')[0]!
    await expect(startSession(setup([event, { ...event, timestamp: earlier }]))).rejects.toThrow('Conflicting event ID')
    await expect(startSession(setup([undo('bad', 'missing')]))).rejects.toThrow('unknown review')
    const broken = setup(cardEvents('x'))
    broken.scheduler = { ...scheduler, dueDate: () => { throw new Error('scheduler failed') } }
    await expect(startSession(broken)).rejects.toThrow('scheduler failed')
  })
})

describe('gradeCard', () => {
  it('persists a replayable review in storage', async () => {
    const storage = createMemoryStorage(scheduler)
    await storage.appendEvents(cardEvents('x'))
    const services = { storage, scheduler, clock: { now: () => now }, ids: { generate: () => 'review-id' } }
    await gradeCard('x', 'hard', services)
    expect((await storage.readEvents()).map(event => event.type)).toEqual(['noteAdded', 'cardAdded', 'cardReviewed'])
    expect(await storage.readCards()).toHaveLength(1)
  })
  it('appends a review with the current scheduling state and scheduler result', async () => {
    const services = setup([...cardEvents('x'), review('x', 'old', earlier)])
    const before = { scheduler: 'test', data: 1 }
    const after = { scheduler: 'test', data: 2 }
    services.scheduler = { ...scheduler, review: vi.fn(state => state.data === null ? before : after) }
    services.ids.generate = vi.fn(() => 'new-review')
    services.storage.appendEvent = vi.fn(async () => {})
    await gradeCard('x', 'easy', services)
    expect(services.storage.appendEvent).toHaveBeenCalledWith({
      id: 'new-review', schemaVersion: 1, timestamp: now, type: 'cardReviewed',
      review: { id: 'new-review', schemaVersion: 1, cardId: 'x', timestamp: now, grade: 'easy', stateBefore: before, stateAfter: after },
    })
  })

  it('rejects missing cards, invalid grades, bad clock values and causal clock rollback without appending', async () => {
    const services = setup(cardEvents('x'))
    services.storage.appendEvent = vi.fn(async () => {})
    await expect(gradeCard('missing', 'good', services)).rejects.toThrow()
    await expect(gradeCard('x', 'bad' as never, services)).rejects.toThrow()
    services.clock.now = vi.fn(() => 'invalid')
    await expect(gradeCard('x', 'good', services)).rejects.toThrow()
    services.clock.now = vi.fn(() => '2025-01-01T00:00:00.000Z')
    await expect(gradeCard('x', 'good', services)).rejects.toThrow()
    expect(services.storage.appendEvent).not.toHaveBeenCalled()
  })

  it('propagates scheduler and storage failures', async () => {
    const services = setup(cardEvents('x'))
    services.scheduler = { ...scheduler, review: () => { throw new Error('scheduler failed') } }
    services.storage.appendEvent = vi.fn(async () => {})
    await expect(gradeCard('x', 'good', services)).rejects.toThrow('scheduler failed')
    expect(services.storage.appendEvent).not.toHaveBeenCalled()
    services.scheduler = scheduler
    services.storage.appendEvent = vi.fn().mockRejectedValue(new Error('disk failed'))
    await expect(gradeCard('x', 'good', services)).rejects.toThrow('disk failed')
  })
})