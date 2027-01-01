import { describe, expect, it, vi } from 'vitest'
import { createSyncLock } from '../src/infra/storage/syncLock'
import { memoryLocks } from './memory-locks'

describe('sync lock', () => {
  it('runs one action per database and releases after success or failure', async () => {
    const locks = memoryLocks()
    const [first, second, other] = [createSyncLock('a', locks), createSyncLock('a', locks), createSyncLock('b', locks)]
    const skipped = vi.fn(async () => 0)
    expect(await first.tryRun(async () => {
      expect(await second.tryRun(skipped)).toEqual({ kind: 'busy' })
      return other.tryRun(async () => 1)
    })).toEqual({ kind: 'ran', value: { kind: 'ran', value: 1 } })
    expect(skipped).not.toHaveBeenCalled()

    await expect(first.tryRun(async () => { throw new Error('stop') })).rejects.toThrow('stop')
    expect(await second.tryRun(async () => 2)).toEqual({ kind: 'ran', value: 2 })
  })

  it('runs nothing if Web Locks are missing or refused', async () => {
    const action = vi.fn(async () => 0)
    vi.stubGlobal('navigator', {})
    try {
      expect(await createSyncLock('a').tryRun(action)).toEqual({ kind: 'exclusionUnavailable' })
    } finally {
      vi.unstubAllGlobals()
    }
    const refusing = { ...memoryLocks(), request: () => Promise.reject(new DOMException('Blocked', 'SecurityError')) }
    expect(await createSyncLock('a', refusing).tryRun(action)).toEqual({ kind: 'exclusionUnavailable' })
    expect(action).not.toHaveBeenCalled()
  })
})
