import type { IdGenerator } from '../../core/ports/IdGenerator'
import type { ExchangeRecord, SyncConnection, SyncRecords } from '../../core/ports/SyncRecords'

const SYNC = 'sync'
const CONNECTION = 'connection'
const exchangeKey = (accountId: string) => ['exchange', accountId]
const unused: ExchangeRecord = { observed: [] }

export function upgradeSyncStore(db: IDBDatabase) {
  db.createObjectStore(SYNC)
}

export function createSyncRecords(db: IDBDatabase, ids: IdGenerator): SyncRecords {
  /** Run `action` on the stored connection in one transaction. An exception aborts it. */
  function withConnection<T>(mode: IDBTransactionMode, initial: T, action: (
    store: IDBObjectStore, connection: SyncConnection | undefined, finish: (value: T) => void, attempt: (step: () => void) => void,
  ) => void): Promise<T> {
    return new Promise((resolve, reject) => {
      const transaction = db.transaction(SYNC, mode)
      const store = transaction.objectStore(SYNC)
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
    updateExchange(expected, update) {
      const { installationId, accountId } = expected
      return withConnection('readwrite', false, (store, connection, finish, attempt) => {
        if (connection?.installationId !== installationId || connection.accountId !== accountId) return
        const key = exchangeKey(accountId)
        const current = store.get(key)
        current.onsuccess = () => attempt(() => {
          store.put(update(current.result ?? unused), key)
          finish(true)
        })
      })
    },
  }
}
