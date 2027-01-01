import { canonical } from '../../core/log'
import type { IdGenerator } from '../../core/ports/IdGenerator'
import type { CommitResult, ExchangeRecord, LocalCapture, SyncConnection, SyncRecords } from '../../core/ports/SyncRecords'
import { historyRecords } from '../../core/storage/history'
import { mergeAdditions, type PortableHistory } from '../../core/sync'
import { savedLexemeStore } from './lexiconStore'

export const syncStore = 'sync'
const CONNECTION = 'connection'
const REPAIRED = 'repaired'
const exchangeKey = (accountId: string) => ['exchange', accountId]
const unused: ExchangeRecord = { observed: [] }

/** Names of the stores holding events and settings, and the settings history key. */
interface HistoryStores {
  readonly events: string
  readonly settings: string
  readonly settingsHistory: string
}

type Attempt = (step: () => void) => void

export function upgradeSyncStore(db: IDBDatabase) {
  db.createObjectStore(syncStore)
}

/**
 * Permanently stop this store from exchanging its history. Call this in the transaction that replaces or
 * removes stored events, which must include `syncStore`. If it throws, abort that transaction.
 */
export function blockSyncAfterRepair(transaction: IDBTransaction) {
  transaction.objectStore(syncStore).put(true, REPAIRED)
}

function sameConnection(stored: SyncConnection | undefined, expected: SyncConnection) {
  return stored?.installationId === expected.installationId && stored.accountId === expected.accountId
}

/** Covers stored contents in full, because a saved lexeme can change without a new version. */
const markerOf = (history: PortableHistory) => canonical(history)

export function createSyncRecords(db: IDBDatabase, ids: IdGenerator, names: HistoryStores, libraryChanged: () => void): SyncRecords {
  const historyStores = [names.events, names.settings, savedLexemeStore]

  /** Run `action` on the stored connection in one transaction. An exception aborts it. */
  function withConnection<T>(mode: IDBTransactionMode, initial: T, action: (
    store: IDBObjectStore, connection: SyncConnection | undefined, finish: (value: T) => void, attempt: Attempt,
  ) => void, otherStores: readonly string[] = []): Promise<T> {
    return new Promise((resolve, reject) => {
      const transaction = db.transaction([syncStore, ...otherStores], mode)
      const store = transaction.objectStore(syncStore)
      let result = initial
      let failure: unknown
      const attempt = (step: () => void) => {
        try {
          step()
        } catch (error) {
          failure = error
          transaction.abort()
        }
      }
      const current = store.get(CONNECTION)
      current.onsuccess = () => attempt(() => action(store, current.result, value => { result = value }, attempt))
      transaction.oncomplete = () => resolve(result)
      transaction.onabort = () => reject(failure ?? transaction.error ?? new Error('Sync record transaction aborted'))
    })
  }

  /** Read the repair block, the account's exchange record and every portable store, then continue in the same transaction. */
  function readLocal(store: IDBObjectStore, accountId: string, attempt: Attempt, next: (exchange: ExchangeRecord, history: PortableHistory, repaired: boolean) => void) {
    const { transaction } = store
    const settingsStore = transaction.objectStore(names.settings)
    const events = transaction.objectStore(names.events).getAll()
    const settings = settingsStore.get('current')
    const settingsHistory = settingsStore.get(names.settingsHistory)
    const savedLexemes = transaction.objectStore(savedLexemeStore).getAll()
    const repaired = store.getKey(REPAIRED)
    const exchange = store.get(exchangeKey(accountId))
    // IndexedDB completes the earlier reads first.
    exchange.onsuccess = () => attempt(() => next(exchange.result ?? unused, {
      events: events.result,
      settings: settings.result ?? {},
      settingsHistory: { version: 1, records: historyRecords(settingsHistory.result) },
      savedLexemes: savedLexemes.result,
    }, repaired.result !== undefined))
  }

  return {
    read() {
      return withConnection<Awaited<ReturnType<SyncRecords['read']>>>('readonly', undefined, (store, connection, finish) => {
        if (!connection) return
        const exchange = store.get(exchangeKey(connection.accountId))
        exchange.onsuccess = () => finish({ connection, exchange: exchange.result ?? unused })
      })
    },
    async connect(accountId) {
      if (!accountId.trim()) throw new Error('Missing account ID')
      const connection = await withConnection<SyncConnection | undefined>('readwrite', undefined, (store, existing, finish) => {
        const next = existing ?? { installationId: ids.generate(), accountId }
        if (!existing) store.add(next, CONNECTION)
        finish(next)
      })
      return connection!
    },
    declineJoin(expected) {
      return withConnection('readwrite', false, (store, connection, finish, attempt) => {
        if (!sameConnection(connection, expected)) return
        const key = exchangeKey(expected.accountId)
        const current = store.get(key)
        current.onsuccess = () => attempt(() => {
          if ((current.result as ExchangeRecord | undefined)?.joined) return
          store.delete(key)
          store.delete(CONNECTION)
          finish(true)
        })
      })
    },
    updateExchange(expected, update) {
      return withConnection('readwrite', false, (store, connection, finish, attempt) => {
        if (!sameConnection(connection, expected)) return
        const key = exchangeKey(expected.accountId)
        const current = store.get(key)
        current.onsuccess = () => attempt(() => {
          store.put(update(current.result ?? unused), key)
          finish(true)
        })
      })
    },
    capture() {
      return withConnection<LocalCapture | undefined>('readonly', undefined, (store, connection, finish, attempt) => {
        if (!connection) return
        readLocal(store, connection.accountId, attempt, (exchange, history, repaired) => {
          finish({ connection, exchange, history, marker: markerOf(history), ...(repaired && { repaired }) })
        })
      }, historyStores)
    },
    async commit({ connection: expected, marker }, merged, update) {
      const copy = structuredClone(merged)
      let added = false
      const result = await withConnection<CommitResult>('readwrite', 'disconnected', (store, connection, finish, attempt) => {
        if (!sameConnection(connection, expected)) return
        readLocal(store, expected.accountId, attempt, (exchange, local, repaired) => {
          if (repaired) {
            finish('repaired')
            return
          }
          if (markerOf(local) !== marker) {
            finish('changed')
            return
          }
          const additions = mergeAdditions(local, copy)
          const { transaction } = store
          const events = transaction.objectStore(names.events)
          const settings = transaction.objectStore(names.settings)
          const words = transaction.objectStore(savedLexemeStore)
          for (const event of additions.events) events.add(event)
          if (additions.records.length) {
            settings.put({ version: 1, records: [...local.settingsHistory.records, ...additions.records] }, names.settingsHistory)
          }
          if (additions.settings) settings.put(additions.settings, 'current')
          for (const item of additions.savedLexemes) words.put(item, item.lexeme.id)
          store.put(update(exchange), exchangeKey(expected.accountId))
          added = additions.events.length > 0
          finish('committed')
        })
      }, historyStores)
      if (added) libraryChanged()
      return result
    },
  }
}
