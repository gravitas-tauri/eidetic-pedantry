import 'fake-indexeddb/auto'
import { describe, expect, it, vi } from 'vitest'
import type { AccessResult, SyncAccess } from '../src/core/ports/SyncAccess'
import { authoriseAccount } from '../src/core/sync/access'
import { createFsrsScheduler } from '../src/infra/scheduler/fsrs'
import { createIndexedDbStorage } from '../src/infra/storage/indexeddb'

const open = (name: string) => createIndexedDbStorage(createFsrsScheduler(), name)
const accessTo = (accountId: string) => ({
  request: vi.fn<SyncAccess['request']>(async () => ({ kind: 'granted', accountId })),
})

describe('authorising an account', () => {
  it('binds the chosen account and adds nothing else', async () => {
    const { syncRecords: sync, readEvents } = await open('access-first')
    const access = accessTo('a')
    const result = await authoriseAccount(access, sync)
    expect(access.request).toHaveBeenCalledExactlyOnceWith({ chooseAccount: true })
    expect(result).toEqual({ kind: 'connected', connection: { installationId: expect.any(String), accountId: 'a' } })
    expect(await sync.read()).toEqual({ connection: (result as { connection: unknown }).connection, exchange: { observed: [] } })
    expect(await readEvents()).toEqual([])
  })

  it('asks for the window before reading storage', () => {
    const access = accessTo('a')
    const records = { read: vi.fn(), connect: vi.fn() }
    void authoriseAccount(access, records, { connection: { installationId: 'i', accountId: 'a' } })
    expect(access.request).toHaveBeenCalledExactlyOnceWith({ chooseAccount: false })
    expect(records.read).not.toHaveBeenCalled()
  })

  it.each(['cancelled', 'refused', 'blocked', 'notReady', 'unverified', 'unavailable'] as const)('leaves the store unconnected when %s', async kind => {
    const { syncRecords: sync } = await open(`access-${kind}`)
    const access = { request: async (): Promise<AccessResult> => ({ kind }) }
    expect(await authoriseAccount(access, sync)).toEqual({ kind })
    expect(await sync.read()).toBeUndefined()
  })

  it('renews the same account and keeps its exchange record', async () => {
    const { syncRecords: sync } = await open('access-renew')
    const connection = await sync.connect('a')
    await sync.updateExchange(connection, current => ({ ...current, joined: true, lastConfirmedAt: '2027-01-01T00:00:00.000Z' }))
    const before = await sync.read()
    expect(await authoriseAccount(accessTo('a'), sync, { connection })).toEqual({ kind: 'connected', connection })
    expect(await sync.read()).toEqual(before)
  })

  it('reports another account without rebinding, when renewing or connecting', async () => {
    const { syncRecords: sync } = await open('access-other')
    const connection = await sync.connect('a')
    const before = await sync.read()
    const access = accessTo('b')
    expect(await authoriseAccount(access, sync, { connection, chooseAccount: true })).toEqual({ kind: 'differentAccount' })
    expect(access.request).toHaveBeenCalledWith({ chooseAccount: true })
    expect(await authoriseAccount(accessTo('b'), sync)).toEqual({ kind: 'differentAccount' })
    expect(await sync.read()).toEqual(before)
  })

  it('never recreates or adopts a connection that changed while the window was open', async () => {
    const { syncRecords: sync } = await open('access-gone')
    const connection = await sync.connect('a')
    await sync.declineJoin(connection)
    expect(await authoriseAccount(accessTo('a'), sync, { connection })).toEqual({ kind: 'disconnected' })
    expect(await sync.read()).toBeUndefined()

    await sync.connect('a')
    expect(await authoriseAccount(accessTo('a'), sync, { connection })).toEqual({ kind: 'disconnected' })
  })
})
