import 'fake-indexeddb/auto'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { Storage } from '../src/core/storage'
import { createFsrsScheduler } from '../src/infra/scheduler/fsrs'
import { createIndexedDbStorage } from '../src/infra/storage/indexeddb'
import { createMemoryStorage } from '../src/infra/storage/memory'

const scheduler = createFsrsScheduler()
const timestamp = '2026-01-01T12:00:00.000Z'
let database = 0
const closes: (() => void)[] = []
afterEach(() => {
  for (const close of closes.splice(0)) close()
  vi.restoreAllMocks()
})

const adapters: [string, () => Promise<Storage>][] = [
  ['memory', async () => createMemoryStorage(scheduler)],
  ['IndexedDB', async () => {
    const storage = await createIndexedDbStorage(scheduler, `settings-recovery-${++database}`)
    closes.push(() => storage.close())
    return storage
  }],
]

describe.each(adapters)('%s settings recovery', (_name, create) => {
  it('preserves independent saves and rejects a stale preferences edit', async () => {
    const storage = await create()
    await storage.writeSettings({ other: 1 })
    expect(await Promise.all([
      storage.updateSetting({ key: 'preferences', value: 'first', expected: undefined }),
      storage.updateSetting({ key: 'studySession', value: { size: 4 } }),
      storage.updateSetting({ key: 'preferences', value: 'second', expected: undefined }),
    ])).toEqual([true, true, false])
    expect(await storage.readSettings()).toEqual({ other: 1, preferences: 'first', studySession: { size: 4 } })
  })

  it('checks the original limits even when the editor opened without saved limits', async () => {
    const storage = await create()
    const value = { size: 12, minimumNew: 2 }
    await storage.updateSetting({ key: 'studySession', value })
    const before = await storage.readSettingsHistory()
    const next = { size: 14, minimumNew: 3 }
    expect(await storage.updateSetting({ key: 'studySession', expected: undefined, value: next })).toBe(false)
    expect(await storage.readSettingsHistory()).toEqual(before)
    expect(await storage.readSettings()).toEqual({ studySession: value })
    expect(await storage.updateSetting({ key: 'studySession', expected: value, value: next })).toBe(true)
  })

  it('records independent snapshots and preserves other settings and events', async () => {
    const storage = await create()
    const original = { nested: [1, { invalid: true }], extra: 'x' }
    const replacement = { limit: 10 }
    await storage.writeSettings({ studySession: original, theme: 'dark' })
    expect(await storage.readSettingsRecoveryLog()).toEqual([])
    expect(await storage.recoverStudySessionSettings({ extra: 'x', nested: [1, { invalid: true }] }, replacement, 'r1', timestamp)).toBe(true)
    original.nested.push(2)
    replacement.limit = 99
    expect(await storage.readSettings()).toEqual({ studySession: { limit: 10 }, theme: 'dark' })
    expect(await storage.readSettingsRecoveryLog()).toEqual([{ id: 'r1', timestamp, reason: 'invalid-study-session-settings', original: { nested: [1, { invalid: true }], extra: 'x' }, replacement: { limit: 10 } }])
    const log = await storage.readSettingsRecoveryLog()
    ;(log as unknown[]).pop()
    await storage.writeSettings({ studySession: false })
    expect(await storage.readSettingsRecoveryLog()).toHaveLength(1)
    expect(await storage.recoverStudySessionSettings(false, null, 'r2', timestamp)).toBe(true)
    expect((await storage.readSettingsRecoveryLog()).map(entry => entry.id)).toEqual(['r1', 'r2'])
    expect(await storage.readEvents()).toEqual([])
  })

  it('does not write on stale or missing values and rejects duplicate IDs', async () => {
    const storage = await create()
    expect(await storage.recoverStudySessionSettings(null, {}, 'r1', timestamp)).toBe(false)
    await storage.writeSettings({ studySession: null, other: 1 })
    expect(await storage.recoverStudySessionSettings(false, {}, 'r1', timestamp)).toBe(false)
    expect(await storage.recoverStudySessionSettings(null, {}, 'r1', timestamp)).toBe(true)
    await expect(storage.recoverStudySessionSettings({}, { limit: 1 }, 'r1', timestamp)).rejects.toThrow(/duplicate/i)
    expect(await storage.readSettings()).toEqual({ studySession: {}, other: 1 })
    expect(await storage.readSettingsRecoveryLog()).toHaveLength(1)
  })

  it('serializes competing recoveries', async () => {
    const storage = await create()
    await storage.writeSettings({ studySession: 'bad' })
    expect((await Promise.all([
      storage.recoverStudySessionSettings('bad', { value: 1 }, 'a', timestamp),
      storage.recoverStudySessionSettings('bad', { value: 2 }, 'b', timestamp),
    ])).sort()).toEqual([false, true])
    expect(await storage.readSettingsRecoveryLog()).toHaveLength(1)
  })
})

describe('IndexedDB settings recovery durability', () => {
  it('persists across connections and serializes competing connections', async () => {
    const name = `settings-recovery-${++database}`
    const first = await createIndexedDbStorage(scheduler, name)
    const second = await createIndexedDbStorage(scheduler, name)
    closes.push(() => first.close(), () => second.close())
    await first.writeSettings({ studySession: ['bad'] })
    const results = await Promise.all([
      first.recoverStudySessionSettings(['bad'], { value: 1 }, 'a', timestamp),
      second.recoverStudySessionSettings(['bad'], { value: 2 }, 'b', timestamp),
    ])
    expect(results.sort()).toEqual([false, true])
    first.close()
    const reopened = await createIndexedDbStorage(scheduler, name)
    closes.push(() => reopened.close())
    expect(await reopened.readSettingsRecoveryLog()).toHaveLength(1)
  })

  it('rolls back the log if the settings write fails', async () => {
    const storage = await createIndexedDbStorage(scheduler, `settings-recovery-${++database}`)
    closes.push(() => storage.close())
    await storage.writeSettings({ studySession: 'bad', theme: 'dark' })
    const put = IDBObjectStore.prototype.put
    let calls = 0
    vi.spyOn(IDBObjectStore.prototype, 'put').mockImplementation(function (this: IDBObjectStore, ...args) {
      if (++calls === 2) throw new Error('write failed')
      return put.apply(this, args)
    })
    await expect(storage.recoverStudySessionSettings('bad', {}, 'a', timestamp)).rejects.toThrow('write failed')
    vi.restoreAllMocks()
    expect(await storage.readSettings()).toEqual({ studySession: 'bad', theme: 'dark' })
    expect(await storage.readSettingsRecoveryLog()).toEqual([])
  })

  it('does not replace a malformed existing recovery log', async () => {
    const name = `settings-recovery-${++database}`
    const storage = await createIndexedDbStorage(scheduler, name)
    closes.push(() => storage.close())
    await storage.writeSettings({ studySession: 'bad' })
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open(name)
      request.onsuccess = () => resolve(request.result)
      request.onerror = () => reject(request.error)
    })
    closes.push(() => db.close())
    await new Promise<void>((resolve, reject) => {
      const transaction = db.transaction('settings', 'readwrite')
      transaction.objectStore('settings').put(undefined, 'recoveryLog')
      transaction.oncomplete = () => resolve()
      transaction.onabort = () => reject(transaction.error)
    })
    await expect(storage.recoverStudySessionSettings('bad', {}, 'a', timestamp)).rejects.toThrow('Invalid settings recovery log')
    await expect(storage.readSettingsRecoveryLog()).rejects.toThrow('Invalid settings recovery log')
    expect(await storage.readSettings()).toEqual({ studySession: 'bad' })
  })
})