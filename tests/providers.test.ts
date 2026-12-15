import 'fake-indexeddb/auto'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createServices } from '../src/app/providers'
import type { IndexedDbStorage } from '../src/infra/storage/indexeddb'

afterEach(() => vi.unstubAllGlobals())

describe('browser services', () => {
  it('wires persistent storage and a working scheduler', async () => {
    const first = await createServices()
    const state = first.scheduler.initialState('2026-01-01T00:00:00.000Z')
    expect(first.scheduler.dueDate(state)).toBe('2026-01-01T00:00:00.000Z')
    expect(first.clock.now()).toMatch(/^\d{4}-\d{2}-\d{2}T/)
    await first.storage.writeSettings({ dailyNewLimit: 12 })
    ;(first.storage as IndexedDbStorage).close()

    const second = await createServices()
    expect(await second.storage.readSettings()).toEqual({ dailyNewLimit: 12 })
    ;(second.storage as IndexedDbStorage).close()
  })

  it('fails rather than silently using memory when IndexedDB is unavailable', async () => {
    vi.stubGlobal('indexedDB', undefined)
    await expect(createServices()).rejects.toThrow()
  })
})