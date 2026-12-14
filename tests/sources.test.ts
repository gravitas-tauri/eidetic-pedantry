import { afterEach, describe, expect, it, vi } from 'vitest'
import type { Clock } from '../src/core/ports/Clock'
import type { IdGenerator } from '../src/core/ports/IdGenerator'
import { createFsrsScheduler } from '../src/infra/scheduler/fsrs'
import { cryptoIdGenerator, systemClock } from '../src/infra/platform/sources'

afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
})

describe('time and ID sources', () => {
  it('allows callers to inject fixed sources for reproducible work', () => {
    const clock: Clock = { now: () => '2026-01-01T12:00:00.000Z' }
    const ids: IdGenerator = { generate: () => 'card-1' }
    const scheduler = createFsrsScheduler()
    const createCard = () => ({ id: ids.generate(), state: scheduler.initialState(clock.now()) })

    expect(createCard()).toEqual(createCard())
    expect(createCard().id).toBe('card-1')
    expect(scheduler.dueDate(createCard().state)).toBe(clock.now())
  })

  it('reads the current time as a UTC timestamp', () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-01-01T12:00:00.123Z'))
    expect(systemClock.now()).toBe('2026-01-01T12:00:00.123Z')
    vi.setSystemTime(new Date('2026-01-01T12:00:01.000Z'))
    expect(systemClock.now()).toBe('2026-01-01T12:00:01.000Z')
  })

  it('generates UUIDs using the platform cryptographic source', () => {
    const uuid = '12345678-1234-4123-8123-123456789abc'
    const randomUUID = vi.spyOn(globalThis.crypto, 'randomUUID').mockReturnValue(uuid)
    expect(cryptoIdGenerator.generate()).toBe(uuid)
    expect(randomUUID).toHaveBeenCalledOnce()
  })
})