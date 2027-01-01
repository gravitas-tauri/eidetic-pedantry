import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { ExchangeResult } from '../src/core/sync/exchange'
import { createSyncTriggers, type SyncOutcome } from '../src/core/sync/triggers'
import { browserTimers } from '../src/infra/platform/lifecycle'
import { systemClock } from '../src/infra/platform/sources'

const second = 1000
const minute = 60 * second

beforeEach(() => { vi.useFakeTimers({ now: new Date('2027-01-01T10:00:00.000Z') }) })
afterEach(() => { vi.useRealTimers() })

/** Time passes only through `wait`. Each exchange stays open until it is finished. */
function setup() {
  const open: { resolve: (result: ExchangeResult) => void; reject: (error: unknown) => void }[] = []
  const exchange = vi.fn(() => new Promise<ExchangeResult>((resolve, reject) => { open.push({ resolve, reject }) }))
  const outcomes: SyncOutcome[] = []
  const device = { ready: true }
  const listeners = new Set<() => void>()
  const triggers = createSyncTriggers({
    exchange, ready: () => device.ready, clock: systemClock, timers: browserTimers,
    lifecycle: { onResume(listener) { listeners.add(listener); return () => { listeners.delete(listener) } } },
    onOutcome: outcome => outcomes.push(outcome),
  })
  const settle = () => vi.advanceTimersByTimeAsync(0)
  return {
    triggers, exchange, outcomes, device,
    resume: () => listeners.forEach(listener => listener()),
    listening: () => listeners.size,
    started: () => exchange.mock.calls.length,
    async finish(result: ExchangeResult = { kind: 'confirmed', at: systemClock.now() }) {
      open.shift()!.resolve(result)
      await settle()
    },
    async fail(error: unknown) {
      open.shift()!.reject(error)
      await settle()
    },
  }
}
const wait = (milliseconds: number) => vi.advanceTimersByTimeAsync(milliseconds)

describe('opening, returning and reconnecting', () => {
  it('exchanges without local changes and shares simultaneous triggers', async () => {
    const { triggers, resume, started, finish, outcomes } = setup()
    const opened = triggers.exchangeNow()
    resume()
    resume()
    expect(started()).toBe(1)
    await wait(second)
    const at = systemClock.now()
    await finish()
    expect(await opened).toEqual({ kind: 'confirmed', at })
    expect(outcomes).toEqual([{ kind: 'confirmed', at }])
    expect(started()).toBe(1)

    resume()
    expect(started()).toBe(2)
  })

  it('never exchanges while idle', async () => {
    const { triggers, started, finish } = setup()
    void triggers.exchangeNow()
    await wait(second)
    await finish()
    expect(vi.getTimerCount()).toBe(0)
    await wait(24 * 60 * minute)
    expect(started()).toBe(1)
  })

  it('keeps changes without a timer while offline or without access, then sends them on return', async () => {
    const { triggers, device, resume, started } = setup()
    device.ready = false
    expect(await triggers.exchangeNow()).toEqual({ kind: 'notReady' })
    triggers.localChange()
    await wait(60 * minute)
    expect(started()).toBe(0)
    expect(vi.getTimerCount()).toBe(0)
    device.ready = true
    resume()
    expect(started()).toBe(1)
  })
})

describe('local changes outside a session', () => {
  it('exchanges 30 seconds after the last change', async () => {
    const { triggers, started } = setup()
    triggers.localChange()
    await wait(20 * second)
    triggers.localChange()
    await wait(30 * second - 1)
    expect(started()).toBe(0)
    await wait(1)
    expect(started()).toBe(1)
  })

  it('exchanges 5 minutes after the first change during continuous editing', async () => {
    const { triggers, started, finish } = setup()
    for (let elapsed = 0; elapsed < 5 * minute; elapsed += 10 * second) {
      triggers.localChange()
      expect(started()).toBe(0)
      await wait(10 * second)
    }
    expect(started()).toBe(1)
    await finish()
    expect(vi.getTimerCount()).toBe(0)
  })

  it('starts a new 5 minute limit after an exchange', async () => {
    const { triggers, resume, started, finish } = setup()
    triggers.localChange()
    await wait(20 * second)
    resume()
    await wait(1)
    await finish()
    for (let elapsed = 0; elapsed < 5 * minute; elapsed += 10 * second) {
      triggers.localChange()
      expect(started()).toBe(1)
      await wait(10 * second)
    }
    expect(started()).toBe(2)
  })
})

describe('sessions', () => {
  it.each([20, 3])('sends %i reviews in one exchange at the end', async count => {
    const { triggers, started, finish } = setup()
    triggers.sessionStarted()
    for (let review = 0; review < count; review++) {
      triggers.localChange()
      await wait(minute)
    }
    expect(started()).toBe(0)
    triggers.sessionEnded()
    expect(started()).toBe(1)
    await finish()
    await wait(60 * minute)
    expect(started()).toBe(1)
  })

  it('holds an earlier edit until the session ends', async () => {
    const { triggers, started } = setup()
    triggers.localChange()
    triggers.sessionStarted()
    await wait(10 * minute)
    expect(started()).toBe(0)
    triggers.sessionEnded()
    expect(started()).toBe(1)
  })

  it('does not exchange at the end when nothing is pending', () => {
    const { triggers, started } = setup()
    triggers.sessionEnded()
    triggers.sessionStarted()
    triggers.sessionEnded()
    expect(started()).toBe(0)
  })

  it('sends the remaining work in one follow-up when the session ends during a transfer', async () => {
    const { triggers, started, finish } = setup()
    triggers.sessionStarted()
    triggers.localChange()
    await wait(second)
    const manual = triggers.exchangeNow()
    await wait(second)
    const at = systemClock.now()
    triggers.localChange()
    triggers.sessionEnded()
    expect(started()).toBe(1)
    await finish({ kind: 'confirmed', at })
    expect(await manual).toEqual({ kind: 'confirmed', at })
    expect(started()).toBe(2)
    await wait(second)
    await finish()
    await wait(60 * minute)
    expect(started()).toBe(2)
  })

  it('leaves reviews saved during a transfer for the end of the session', async () => {
    const { triggers, resume, started, finish } = setup()
    triggers.sessionStarted()
    resume()
    triggers.localChange()
    await finish()
    await wait(60 * minute)
    expect(started()).toBe(1)
    triggers.sessionEnded()
    expect(started()).toBe(2)
  })

  it('includes reviews saved before a later trigger during the same transfer', async () => {
    const { triggers, resume, started, finish } = setup()
    triggers.sessionStarted()
    resume()
    triggers.localChange()
    resume()
    await finish()
    expect(started()).toBe(2)
  })
})

describe('changes during a transfer', () => {
  it('skips the follow-up when the exchange already included the change', async () => {
    const { triggers, started, finish } = setup()
    void triggers.exchangeNow()
    triggers.localChange()
    await wait(1)
    await finish()
    expect(started()).toBe(1)
    expect(vi.getTimerCount()).toBe(0)
  })

  it('follows up once, then returns to the usual delay', async () => {
    const { triggers, started, finish } = setup()
    void triggers.exchangeNow()
    triggers.localChange()
    await finish()
    expect(started()).toBe(2)
    triggers.localChange()
    await finish()
    expect(started()).toBe(2)
    await wait(30 * second - 1)
    expect(started()).toBe(2)
    await wait(1)
    expect(started()).toBe(3)
  })

  it('follows up after an unconfirmed exchange, but does not retry without new changes', async () => {
    const { triggers, started, finish } = setup()
    void triggers.exchangeNow()
    triggers.localChange()
    await wait(second)
    await finish({ kind: 'unconfirmed' })
    expect(started()).toBe(2)
    await finish({ kind: 'unconfirmed' })
    await wait(60 * minute)
    expect(started()).toBe(2)
  })
})

describe('unsuccessful exchanges', () => {
  it.each(['unavailable', 'storageFull', 'unconfirmed', 'busy'] as const)('keeps changes pending after %s', async kind => {
    const { triggers, started, finish, outcomes } = setup()
    triggers.localChange()
    await wait(30 * second)
    await finish({ kind })
    expect(outcomes).toEqual([{ kind }])
    await wait(60 * minute)
    expect(started()).toBe(1)
    triggers.sessionStarted()
    triggers.sessionEnded()
    expect(started()).toBe(2)
  })

  it.each(['unavailable', 'incomplete', 'unconfirmed'] as const)('tries once more after %s if the app returned during the transfer', async kind => {
    const { triggers, resume, started, finish } = setup()
    triggers.sessionStarted()
    triggers.localChange()
    await wait(second)
    triggers.sessionEnded()
    resume()
    resume()
    await finish({ kind })
    expect(started()).toBe(2)
    await finish({ kind })
    await wait(60 * minute)
    expect(started()).toBe(2)
  })

  it('does not retry at once when another window is exchanging', async () => {
    const { triggers, started, finish } = setup()
    const manual = triggers.exchangeNow()
    triggers.localChange()
    void triggers.exchangeNow()
    await finish({ kind: 'busy' })
    expect(await manual).toEqual({ kind: 'busy' })
    expect(started()).toBe(1)
  })

  it('still limits continuous editing after a timer fires during a transfer that fails', async () => {
    const { triggers, started, fail } = setup()
    void triggers.exchangeNow()
    for (let elapsed = 0; elapsed < 5 * minute; elapsed += 10 * second) {
      triggers.localChange()
      await wait(10 * second)
    }
    await fail(new Error('Storage failed'))
    for (let elapsed = 0; elapsed < 5 * minute; elapsed += 10 * second) {
      triggers.localChange()
      expect(started()).toBe(1)
      await wait(10 * second)
    }
    expect(started()).toBe(2)
  })

  it.each<ExchangeResult>([
    { kind: 'choices', basis: 'basis', conflicts: [], notes: [] },
    { kind: 'joinUnconfirmed' },
    { kind: 'discoveryProblem', problem: { kind: 'missing', copyIds: ['copy'] } },
    { kind: 'mergeProblem', problem: { kind: 'savedLexemes', conflicts: [] }, copyIds: [] },
    { kind: 'repaired' },
    { kind: 'disconnected' },
    { kind: 'exclusionUnavailable' },
  ])('waits for the person after $kind and checks again on return', async result => {
    const { triggers, resume, started, finish } = setup()
    void triggers.exchangeNow()
    triggers.localChange()
    await finish(result)
    triggers.localChange()
    triggers.sessionStarted()
    triggers.localChange()
    triggers.sessionEnded()
    await wait(60 * minute)
    expect(started()).toBe(1)

    resume()
    expect(started()).toBe(2)
    await wait(1)
    await finish()
    triggers.localChange()
    await wait(30 * second)
    expect(started()).toBe(3)
  })

  it('reports a rejected exchange without retrying it', async () => {
    const { triggers, started, fail, outcomes } = setup()
    const error = new Error('The database connection is closing')
    const manual = triggers.exchangeNow()
    await fail(error)
    expect(await manual).toEqual({ kind: 'failed', error })
    expect(outcomes).toEqual([{ kind: 'failed', error }])
    await wait(60 * minute)
    expect(started()).toBe(1)
  })
})

describe('stopping', () => {
  it('starts and reports nothing more, even if a transfer is under way', async () => {
    const { triggers, listening, started, finish, outcomes } = setup()
    const manual = triggers.exchangeNow()
    triggers.localChange()
    triggers.stop()
    expect(listening()).toBe(0)
    expect(vi.getTimerCount()).toBe(0)
    await finish({ kind: 'unconfirmed' })
    expect(await manual).toEqual({ kind: 'unconfirmed' })
    triggers.localChange()
    expect(await triggers.exchangeNow()).toEqual({ kind: 'notReady' })
    await wait(60 * minute)
    expect(started()).toBe(1)
    expect(outcomes).toEqual([])
  })
})
