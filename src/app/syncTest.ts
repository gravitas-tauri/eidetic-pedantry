import type { Scheduler } from '../core/scheduler'
import { createGoogleAccess } from '../infra/drive/googleAccess'
import { browserLifecycle, browserTimers } from '../infra/platform/lifecycle'
import { cryptoIdGenerator, systemClock } from '../infra/platform/sources'
import type { IndexedDbStorage } from '../infra/storage/indexeddb'
import { databaseName } from '../infra/storage/storageMode'
import { createSyncLock } from '../infra/storage/syncLock'
import { createSyncService, type SyncService } from './sync'
import SyncControls from './SyncControls.vue'

declare global {
  /** Drives sync from a console or browser test until the app has controls for all of it. */
  var eideticSyncTest: SyncService | undefined
}

/** Connect sync for synthetic histories only. The build fails without a client ID. */
export async function openTestSync(storage: IndexedDbStorage, scheduler: Scheduler): Promise<{ sync: SyncService; syncControls: typeof SyncControls }> {
  const fetch: typeof globalThis.fetch = (...args) => globalThis.fetch(...args)
  const sync = await createSyncService({
    storage, scheduler, fetch,
    access: createGoogleAccess({ clientId: import.meta.env.VITE_GOOGLE_CLIENT_ID, clock: systemClock, fetch }),
    lock: createSyncLock(databaseName),
    clock: systemClock, ids: cryptoIdGenerator, timers: browserTimers, lifecycle: browserLifecycle,
    online: () => navigator.onLine,
    collection: 'history-test',
  })
  globalThis.eideticSyncTest = sync
  return { sync, syncControls: SyncControls }
}
