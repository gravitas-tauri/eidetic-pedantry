import { makeDeckEvent, makeNoteEvents, makeReview } from './fixtures'
import { describe, expect, it, vi } from 'vitest'
import type { Event } from '../src/core/events'
import type { SchedulingState } from '../src/core/model'
import type { Scheduler } from '../src/core/scheduler'
import { createMemoryStorage } from '../src/infra/storage/memory'
import { loadStats } from '../src/modules/stats/load'
import { changeCardVisibility, gradeCard, ReviewClockError, loadSessionSettings, loadStudySnapshot, saveSessionSettings, startSession } from '../src/modules/study'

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
  return [
    makeDeckEvent(),
    ...makeNoteEvents({
      note: { id, targetText: id, meaning: id }, card: { id },
      noteEventId: `a-${id}`, cardEventId: `b-${id}`,
      timestamp: '2025-12-01T00:00:00.000Z', cardTimestamp: '2025-12-01T00:00:01.000Z',
    }),
  ]
}

function review(cardId: string, id: string, timestamp: string): Event {
  return { id, schemaVersion: 1, timestamp, type: 'cardReviewed', review: makeReview({ id, cardId, timestamp }) }
}

function undo(id: string, target: string): Event {
  return { id, schemaVersion: 1, timestamp: now, type: 'reviewUndone', reviewEventId: target }
}

describe('startSession', () => {
  it('uses one fresh snapshot, sorts and deduplicates events', async () => {
    const r = review('z', 'review', earlier)
    const services = setup([...cardEvents('a'), ...cardEvents('z'), r, r].reverse())
    expect((await startSession(services, undefined, () => 0)).map(card => card.id).sort()).toEqual(['a', 'z'])
    expect(services.storage.readEvents).toHaveBeenCalledOnce()
    expect(services.clock.now).toHaveBeenCalledOnce()
  })

  it('does not impose daily caps on new or reviewed cards', async () => {
    const events = [...cardEvents('deleted'), review('deleted', 'old', earlier)]
    for (let i = 0; i < 101; i++) events.push(review('deleted', `r${i}`, '2026-01-02T10:00:00.000Z'))
    events.push({ id: 'delete', schemaVersion: 1, timestamp: '2026-01-02T11:00:00.000Z', type: 'noteDeleted', noteId: 'deleted' })
    for (let i = 0; i < 12; i++) events.push(...cardEvents(`new${i}`))
    events.push(...cardEvents('reviewed'), review('reviewed', 'prior', earlier))
    const queue = await startSession(setup(events), { size: 20, minimumNew: 5 }, () => 0)
    expect(queue.filter(card => card.id === 'reviewed')).toHaveLength(1)
    expect(queue.filter(card => card.id.startsWith('new'))).toHaveLength(12)
  })

  it('reloads data and reclassifies cards after undo', async () => {
    const storage = createMemoryStorage(scheduler)
    await storage.appendEvents([...cardEvents('x'), review('x', 'first', earlier)])
    const services = { storage, scheduler, clock: { now: () => now }, ids: { generate: () => 'unused' } }
    expect(await loadStudySnapshot(services)).toMatchObject({ dueNow: 1, newCards: 0, nextDue: null })
    await storage.appendEvent(undo('undo', 'first'))
    expect(await loadStudySnapshot(services)).toMatchObject({ dueNow: 0, newCards: 1, nextDue: null })
    expect(await startSession(services)).toHaveLength(1)
  })

  it('reports empty and future-only snapshots separately', async () => {
    expect(await loadStudySnapshot(setup([]))).toMatchObject({ cards: [], dueNow: 0, newCards: 0, nextDue: null })
    const services = setup([...cardEvents('x'), review('x', 'r', earlier)])
    services.scheduler = { ...scheduler, dueDate: () => '2026-01-03T12:00:00.000Z' }
    expect(await loadStudySnapshot(services)).toMatchObject({ dueNow: 0, newCards: 0, nextDue: '2026-01-03T12:00:00.000Z' })
    expect(await startSession(services)).toEqual([])
  })

  it('persists validated settings as one pair without removing unrelated settings', async () => {
    const services = setup(cardEvents('x'))
    await services.storage.writeSettings({ other: 'keep' })
    expect(await loadSessionSettings(services)).toEqual({ size: 10, minimumNew: 5 })
    await saveSessionSettings({ size: 2, minimumNew: 1 }, services)
    expect(await services.storage.readSettings()).toEqual({ other: 'keep', studySession: { size: 2, minimumNew: 1 } })
    expect(await loadSessionSettings(services)).toEqual({ size: 2, minimumNew: 1 })
    await expect(saveSessionSettings({ size: 1, minimumNew: 2 }, services)).rejects.toThrow('Invalid session settings')
    await expect(startSession(services, { size: 0, minimumNew: 0 })).rejects.toThrow('Invalid session settings')
    expect(await loadSessionSettings(services)).toEqual({ size: 2, minimumNew: 1 })
  })

  it('recovers invalid saved settings and reports the reset without touching study data', async () => {
    const services = setup(cardEvents('x'))
    const invalid = { size: 0, minimumNew: 0 }
    await services.storage.writeSettings({ studySession: invalid, other: 'keep' })
    const recovered = vi.fn()
    expect(await loadSessionSettings(services, recovered)).toEqual({ size: 10, minimumNew: 5 })
    expect(recovered).toHaveBeenCalledOnce()
    expect(await services.storage.readSettings()).toEqual({ studySession: { size: 10, minimumNew: 5 }, other: 'keep' })
    expect(await services.storage.readEvents()).toEqual(cardEvents('x'))
    expect(await services.storage.readSettingsRecoveryLog()).toMatchObject([{ original: invalid, replacement: { size: 10, minimumNew: 5 }, reason: 'invalid-study-session-settings', timestamp: now }])
  })

  it('re-reads settings changed concurrently instead of overwriting them', async () => {
    const services = setup([])
    await services.storage.writeSettings({ studySession: null })
    vi.spyOn(services.storage, 'recoverStudySessionSettings').mockImplementationOnce(async () => {
      await services.storage.writeSettings({ studySession: { size: 7, minimumNew: 2 } })
      return false
    })
    const recovered = vi.fn()
    expect(await loadSessionSettings(services, recovered)).toEqual({ size: 7, minimumNew: 2 })
    expect(recovered).not.toHaveBeenCalled()
    expect(await services.storage.readSettingsRecoveryLog()).toEqual([])
  })

  it('uses saved defaults for later starts and propagates write failures', async () => {
    const events = Array.from({ length: 12 }, (_, i) => cardEvents(`n${i}`)).flat()
    const services = setup(events)
    expect(await startSession(services, undefined, () => 0)).toHaveLength(10)
    await saveSessionSettings({ size: 3, minimumNew: 0 }, services)
    expect(await startSession(services, undefined, () => 0)).toHaveLength(3)
    services.storage.updateSetting = vi.fn().mockRejectedValue(new Error('settings failed'))
    await expect(saveSessionSettings({ size: 4, minimumNew: 1 }, services)).rejects.toThrow('settings failed')
    expect(await loadSessionSettings(services)).toEqual({ size: 3, minimumNew: 0 })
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
    expect((await storage.readEvents()).map(event => event.type)).toEqual(['deckChanged', 'noteAdded', 'cardAdded', 'cardReviewed'])
    expect(await storage.readCards()).toHaveLength(1)
  })
  it('appends a review without scheduling state', async () => {
    const services = setup([...cardEvents('x'), review('x', 'old', earlier)])
    services.ids.generate = vi.fn(() => 'new-review')
    services.storage.appendEvent = vi.fn(async () => {})
    await gradeCard('x', 'easy', services)
    expect(services.storage.appendEvent).toHaveBeenCalledWith({
      id: 'new-review', schemaVersion: 2, parentIds: [], timestamp: now, type: 'cardReviewed',
      review: { id: 'new-review', schemaVersion: 1, cardId: 'x', timestamp: now, grade: 'easy' },
    })
  })

  it('rejects missing cards, invalid grades, bad clock values and a clock before the card\'s last review without appending', async () => {
    const services = setup([...cardEvents('x'), review('x', 'old', earlier)])
    services.storage.appendEvent = vi.fn(async () => {})
    await expect(gradeCard('missing', 'good', services)).rejects.toThrow()
    await expect(gradeCard('x', 'bad' as never, services)).rejects.toThrow()
    services.clock.now = vi.fn(() => 'invalid')
    await expect(gradeCard('x', 'good', services)).rejects.toThrow()
    services.clock.now = vi.fn(() => '2025-01-01T00:00:00.000Z')
    await expect(gradeCard('x', 'good', services)).rejects.toBeInstanceOf(ReviewClockError)
    expect(services.storage.appendEvent).not.toHaveBeenCalled()
  })

  it('propagates scheduler and storage failures', async () => {
    const services = setup(cardEvents('x'))
    services.scheduler = { ...scheduler, review: () => { throw new Error('scheduler failed') } }
    services.storage = createMemoryStorage(services.scheduler)
    await services.storage.appendEvents(cardEvents('x'))
    await expect(gradeCard('x', 'good', services)).rejects.toThrow('scheduler failed')
    expect(await services.storage.readEvents()).toEqual(cardEvents('x'))
    services.storage.appendEvent = vi.fn().mockRejectedValue(new Error('disk failed'))
    await expect(gradeCard('x', 'good', services)).rejects.toThrow('disk failed')
  })
})
it('filters counts and queues by target and card type without touching history', async () => {
  const events = [...cardEvents('a'), review('a', 'review', earlier), ...makeNoteEvents({
    note: { id: 'b' }, card: { id: 'b', type: 'production' }, noteEventId: 'n2', cardEventId: 'z2',
  })]
  const services = setup(events)
  const preferences = { activeLanguages: ['fr'], enabledCardTypes: ['production'], strictness: 'strict', theme: 'dark' }
  await services.storage.writeSettings({ preferences })
  expect(await loadStudySnapshot(services)).toMatchObject({ dueNow: 0, newCards: 1, nextDue: null })
  expect((await startSession(services)).map(card => card.id)).toEqual(['b'])
  await services.storage.writeSettings({ preferences: { ...preferences, activeLanguages: ['de'] } })
  expect(await loadStudySnapshot(services)).toMatchObject({ cards: [], hasStoredCards: true, dueNow: 0, newCards: 0 })
  await services.storage.writeSettings({ preferences: null })
  expect(await loadStudySnapshot(services)).toMatchObject({ dueNow: 1, newCards: 1 })
  expect(await services.storage.readEvents()).toEqual(events)
})

it('buries until local midnight and resumes suspensions independently without touching reviews', async () => {
  const events = [...cardEvents('a'), ...cardEvents('b').slice(1), ...cardEvents('c').slice(1), review('a', 'review', earlier)]
  const services = setup(events)
  const append = vi.spyOn(services.storage, 'appendEvent')
  const midnight = new Date(2026, 0, 3)
  services.clock.now.mockReturnValue(new Date(midnight.getTime() - 1).toISOString())
  await changeCardVisibility('a', 'bury', services)
  await changeCardVisibility('b', 'suspend', services)
  await changeCardVisibility('c', 'suspend', services)
  expect(await changeCardVisibility('b', 'bury', services)).toBe(false)
  expect(await startSession(services)).toEqual([])
  services.clock.now.mockReturnValue(midnight.toISOString())
  expect(await loadStudySnapshot(services)).toMatchObject({ dueNow: 1, newCards: 0 })
  await changeCardVisibility('b', 'resume', services)
  const snapshot = await loadStudySnapshot(services)
  expect(snapshot.newCards).toBe(1)
  expect((await loadStats(services)).stats.maturity.newCards).toBe(2)
  expect(snapshot.suspended.map(card => card.id)).toEqual(['c'])
  expect(snapshot.reviews).toHaveLength(1)
  expect(append).not.toHaveBeenCalled()
})
