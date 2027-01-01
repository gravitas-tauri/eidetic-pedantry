import type { LockOutcome, SyncLock } from '../../core/ports/SyncLock'

/** Exclusive between every window using the named database. Nothing runs if the browser has no usable Web Locks. */
export function createSyncLock(databaseName: string, locks: LockManager | undefined = globalThis.navigator?.locks): SyncLock {
  return {
    async tryRun<T>(action: () => Promise<T>): Promise<LockOutcome<T>> {
      if (!locks) return { kind: 'exclusionUnavailable' }
      let started = false
      try {
        return await locks.request(`sync:${databaseName}`, { ifAvailable: true }, async (lock): Promise<LockOutcome<T>> => {
          if (!lock) return { kind: 'busy' }
          started = true
          return { kind: 'ran', value: await action() }
        })
      } catch (error) {
        if (started) throw error
        // The browser refused the request, for example because storage access is blocked.
        return { kind: 'exclusionUnavailable' }
      }
    },
  }
}
