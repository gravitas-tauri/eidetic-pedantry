import type { InjectionKey, Ref } from 'vue'
import type { Clock } from '../core/ports/Clock'
import type { IdGenerator } from '../core/ports/IdGenerator'
import type { Scheduler } from '../core/scheduler'
import type { Storage } from '../core/storage'
import { systemClock, cryptoIdGenerator } from '../infra/platform/sources'
import { createFsrsScheduler } from '../infra/scheduler/fsrs'
import { createIndexedDbStorage } from '../infra/storage/indexeddb'

/** Dependencies available to features after local storage has opened. */
export interface Services {
  clock: Clock
  ids: IdGenerator
  scheduler: Scheduler
  storage: Storage
  closeStorage?: () => void
}

/** Inject in routed features. The shell renders them only once the ref is populated. */
export const servicesKey: InjectionKey<Readonly<Ref<Services | null>>> = Symbol('services')

/** Build the browser implementations; reject rather than substitute volatile storage. */
export async function createServices(onInvalidated?: () => void): Promise<Services> {
  const scheduler = createFsrsScheduler()
  const storage = await createIndexedDbStorage(scheduler, undefined, onInvalidated)
  return { clock: systemClock, ids: cryptoIdGenerator, scheduler, storage, closeStorage: () => storage.close() }
}