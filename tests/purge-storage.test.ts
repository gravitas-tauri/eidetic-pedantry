import { initialDeck } from './deck-fixture'
import 'fake-indexeddb/auto'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { Event as StorageEvent } from '../src/core/events'
import { createFsrsScheduler } from '../src/infra/scheduler/fsrs'
import { createIndexedDbStorage, purgeIndexedDbStorage } from '../src/infra/storage/indexeddb'
import { createMemoryStorage } from '../src/infra/storage/memory'

const scheduler = createFsrsScheduler()
const timestamp = '2026-01-01T12:00:00.000Z'
const added: StorageEvent = { id: '1', schemaVersion: 1, timestamp, type: 'noteAdded', note: { id: 'n', schemaVersion: 2, targetText: 'bonjour', meaning: 'hello', deckId: 'default', tags: [] } }
let sequence = 0
const closes: (() => void)[] = []

afterEach(() => {
  for (const close of closes.splice(0)) close()
  vi.restoreAllMocks()
})

function openRaw(name: string): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(name)
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
}

describe('storage purge', () => {
  it('clears memory events, settings and recovery records without affecting another instance', async () => {
    const storage = createMemoryStorage(scheduler)
    const other = createMemoryStorage(scheduler)
    await storage.appendEvents([initialDeck, added])
    await other.appendEvents([initialDeck, added])
    await storage.writeSettings({ studySession: 'bad', theme: 'dark' })
    await storage.recoverStudySessionSettings('bad', {}, 'recovery', timestamp)
    await storage.purge()
    expect(await storage.readEvents()).toEqual([])
    expect(await storage.readNotes()).toEqual([])
    expect(await storage.readCards()).toEqual([])
    expect(await storage.readSettings()).toEqual({})
    expect(await storage.readSettingsRecoveryLog()).toEqual([])
    expect(await other.readEvents()).toEqual([initialDeck, added])
    await storage.purge()
    await storage.appendEvents([initialDeck, added])
    expect(await storage.readEvents()).toEqual([initialDeck, added])
  })

  it('deletes the complete database even with invalid events and leaves another database untouched', async () => {
    const name = `purge-${++sequence}`
    const otherName = `purge-other-${sequence}`
    const storage = await createIndexedDbStorage(scheduler, name)
    const other = await createIndexedDbStorage(scheduler, otherName)
    closes.push(() => storage.close(), () => other.close())
    await storage.appendEvents([initialDeck, added])
    await other.appendEvents([initialDeck, added])
    await storage.writeSettings({ studySession: 'bad' })
    await storage.recoverStudySessionSettings('bad', {}, 'recovery', timestamp)
    const raw = await openRaw(name)
    await new Promise<void>((resolve, reject) => {
      const tx = raw.transaction('events', 'readwrite')
      tx.objectStore('events').add({ invalid: true })
      tx.oncomplete = () => resolve()
      tx.onabort = () => reject(tx.error)
    })
    raw.close()
    storage.close()
    const blocked = vi.fn()
    await purgeIndexedDbStorage(blocked, name)
    expect(blocked).not.toHaveBeenCalled()
    const fresh = await createIndexedDbStorage(scheduler, name)
    closes.push(() => fresh.close())
    expect(await fresh.readEvents()).toEqual([])
    expect(await fresh.readSettings()).toEqual({})
    expect(await fresh.readSettingsRecoveryLog()).toEqual([])
    expect(await other.readEvents()).toEqual([initialDeck, added])
    fresh.close()
    await purgeIndexedDbStorage(blocked, name)
  })

  it('closes and invalidates current connections, and rejects stale writes', async () => {
    const name = `purge-${++sequence}`
    let writeAtInvalidation: Promise<void> | undefined
    const invalidated = vi.fn(() => {
      writeAtInvalidation = storage.writeSettings({ stale: true })
      void writeAtInvalidation.catch(() => {})
    })
    const storage = await createIndexedDbStorage(scheduler, name, invalidated)
    closes.push(() => storage.close())
    await storage.appendEvents([initialDeck, added])
    await purgeIndexedDbStorage(() => {}, name)
    expect(invalidated).toHaveBeenCalledOnce()
    await expect(writeAtInvalidation).rejects.toThrow()
    await expect(storage.appendEvents([initialDeck, added])).rejects.toThrow()
    await expect(storage.writeSettings({ stale: true })).rejects.toThrow()
    const fresh = await createIndexedDbStorage(scheduler, name)
    closes.push(() => fresh.close())
    expect(await fresh.readEvents()).toEqual([])
    expect(await fresh.readSettings()).toEqual({})
  })

  it('keeps deletion pending while an uncooperative connection blocks it', async () => {
    const name = `purge-${++sequence}`
    const storage = await createIndexedDbStorage(scheduler, name)
    await storage.appendEvents([initialDeck, added])
    storage.close()
    const raw = await openRaw(name)
    closes.push(() => raw.close())
    let notify!: () => void
    const blocked = new Promise<void>(resolve => { notify = resolve })
    let settled = false
    const deletion = purgeIndexedDbStorage(notify, name).then(() => { settled = true })
    await blocked
    expect(settled).toBe(false)
    const tx = raw.transaction('events', 'readonly')
    const events = tx.objectStore('events').getAll()
    await new Promise<void>((resolve, reject) => {
      tx.oncomplete = () => resolve()
      tx.onabort = () => reject(tx.error)
    })
    expect(events.result).toEqual([initialDeck, added])
    raw.close()
    await deletion
    expect(settled).toBe(true)
  })

  it('rejects a deletion request error without reporting success or altering data', async () => {
    const name = `purge-${++sequence}`
    const storage = await createIndexedDbStorage(scheduler, name)
    closes.push(() => storage.close())
    await storage.appendEvents([initialDeck, added])
    const error = new DOMException('Deletion failed', 'UnknownError')
    vi.spyOn(indexedDB, 'deleteDatabase').mockImplementation(() => {
      const request = { error, onerror: null } as unknown as IDBOpenDBRequest
      queueMicrotask(() => request.onerror?.call(request, new Event('error')))
      return request
    })
    await expect(purgeIndexedDbStorage(() => {}, name)).rejects.toBe(error)
    expect(await storage.readEvents()).toEqual([initialDeck, added])
  })
})