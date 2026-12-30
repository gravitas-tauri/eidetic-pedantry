import type { Lexicon } from '../core/ports/Lexicon'
import { fetchLexicon } from '../infra/lexicon/fetchLexicon'
import { backgroundChecks, type Linking } from '../modules/lexicon'
import { reportError } from '../shared/reportError'
import type { InjectionKey, Ref } from 'vue'
import type { Clock } from '../core/ports/Clock'
import type { IdGenerator } from '../core/ports/IdGenerator'
import type { Scheduler } from '../core/scheduler'
import type { Storage } from '../core/storage'
import { systemClock, cryptoIdGenerator } from '../infra/platform/sources'
import { createFsrsScheduler } from '../infra/scheduler/fsrs'
import { createIndexedDbStorage } from '../infra/storage/indexeddb'
import { databaseName } from '../infra/storage/storageMode'

/** Dependencies available to features after local storage has opened. */
export interface Services {
  clock: Clock
  ids: IdGenerator
  scheduler: Scheduler
  storage: Storage
  lexicon?: Lexicon
  linking?: Linking
  lexicons?: ReturnType<typeof backgroundChecks>
  closeStorage?: () => void
}

/** Inject in routed features. The shell renders them only once the ref is populated. */
export const servicesKey: InjectionKey<Readonly<Ref<Services | null>>> = Symbol('services')

export class IncompatibleData extends Error {}

/** Build the browser implementations; reject rather than substitute volatile storage. */
export async function createServices(onInvalidated?: () => void): Promise<Services> {
  const scheduler = createFsrsScheduler()
  const storage = await createIndexedDbStorage(scheduler, databaseName, onInvalidated)
  try {
    const log = await storage.readEvents()
    const incompatible = log.some(event => {
      if (event.schemaVersion !== 1 && event.schemaVersion !== 2) return true
      switch (event.type) {
        case 'deckChanged': return event.deck.schemaVersion !== 2
        case 'noteAdded':
        case 'noteEdited': return event.note.schemaVersion !== 2
        case 'cardAdded': return event.card.schemaVersion !== 2
        case 'cardReviewed': return event.review.schemaVersion !== 1
        default: return false
      }
    })
    if (incompatible) {
      // noinspection ExceptionCaughtLocallyJS
      throw new IncompatibleData('Unsupported local event or payload format')
    }
    await storage.initializeSettings()
  } catch (error) {
    storage.close()
    throw error
  }
  const lexicon = fetchLexicon({
    baseUrl: import.meta.env.BASE_URL, cacheStorage: globalThis.caches,
    fetch: (...args) => globalThis.fetch(...args),
    online: () => navigator.onLine, reportError,
  })
  const lexicons = backgroundChecks(storage, storage.lexiconStore, lexicon, { generate: cryptoIdGenerator.generate, now: systemClock.now })
  const reconnect = () => { void lexicons.check(false) }
  globalThis.window?.addEventListener('online', reconnect)
  storage.onLibraryChange(() => { void lexicons.check(false) })
  return {
    clock: systemClock, ids: cryptoIdGenerator, scheduler, storage, lexicon, lexicons,
    linking: { storage, store: storage.lexiconStore, clock: systemClock, ids: cryptoIdGenerator, background: lexicons },
    closeStorage() {
      globalThis.window?.removeEventListener('online', reconnect)
      lexicons.stop()
      storage.close()
    },
  }
}
