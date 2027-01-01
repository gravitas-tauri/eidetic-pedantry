import { blockSyncAfterRepair, syncStore } from '../src/infra/storage/syncRecords'

/**
 * Stand in for a local repair until the app has one: remove stored events and block sync in one transaction.
 * `finish` runs last in that transaction. Rejects with nothing changed if anything throws or aborts.
 */
export async function repairStore(name: string, removedIds: readonly string[], { stores = ['events', syncStore], finish }: {
  stores?: readonly string[]
  finish?: (transaction: IDBTransaction) => void
} = {}): Promise<void> {
  const db = await new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(name)
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
  try {
    await new Promise<void>((resolve, reject) => {
      const transaction = db.transaction([...stores], 'readwrite')
      let failure: unknown
      const cursorRequest = transaction.objectStore('events').openCursor()
      cursorRequest.onsuccess = () => {
        try {
          const cursor = cursorRequest.result
          if (cursor) {
            if (removedIds.includes((cursor.value as { id: string }).id)) cursor.delete()
            cursor.continue()
            return
          }
          blockSyncAfterRepair(transaction)
          finish?.(transaction)
        } catch (error) {
          failure = error
          transaction.abort()
        }
      }
      transaction.oncomplete = () => resolve()
      transaction.onabort = () => reject(failure ?? transaction.error ?? new Error('Repair aborted'))
    })
  } finally {
    db.close()
  }
}
