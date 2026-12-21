import type { LexiconCheck, LexiconStore, SavedLexeme } from '../../core/ports/LexiconStore'

const saved = 'savedLexemes'
const checks = 'lexiconChecks'

export function upgradeLexiconStores(db: IDBDatabase) {
  db.createObjectStore(saved)
  db.createObjectStore(checks)
}

export function createLexiconStore(db: IDBDatabase): LexiconStore {
  function put(storeName: string, key: string, value: SavedLexeme | LexiconCheck): Promise<boolean> {
    const copy = structuredClone(value)
    return new Promise((resolve, reject) => {
      const transaction = db.transaction(storeName, 'readwrite')
      const store = transaction.objectStore(storeName)
      const current = store.get(key)
      let written = false
      current.onsuccess = () => {
        if (current.result?.version > copy.version) return
        store.put(copy, key)
        written = true
      }
      transaction.oncomplete = () => resolve(written)
      transaction.onabort = () => reject(transaction.error ?? new Error('Lexicon write aborted'))
    })
  }

  return {
    savedLexemes() {
      return new Promise((resolve, reject) => {
        const transaction = db.transaction(saved)
        const records = transaction.objectStore(saved).getAll()
        transaction.oncomplete = () => resolve(records.result)
        transaction.onabort = () => reject(transaction.error ?? new Error('Saved lexeme read aborted'))
      })
    },
    checks() {
      return new Promise((resolve, reject) => {
        const transaction = db.transaction(checks)
        const store = transaction.objectStore(checks)
        const keys = store.getAllKeys()
        const values = store.getAll()
        transaction.oncomplete = () => resolve(new Map(keys.result.map((key, index) => [String(key), values.result[index]])))
        transaction.onabort = () => reject(transaction.error ?? new Error('Lexicon check read aborted'))
      })
    },
    discardCheck(id, expected) {
      return new Promise((resolve, reject) => {
        const transaction = db.transaction(checks, 'readwrite')
        const store = transaction.objectStore(checks)
        const current = store.get(id)
        current.onsuccess = () => {
          // A different window may already have checked a subsequent edit.
          if (JSON.stringify(current.result) === JSON.stringify(expected)) store.delete(id)
        }
        transaction.oncomplete = () => resolve()
        transaction.onabort = () => reject(transaction.error ?? new Error('Lexicon check removal aborted'))
      })
    },
    saveLexeme: value => put(saved, value.lexeme.id, value),
    saveCheck: (id, value) => put(checks, id, value),
  }
}
