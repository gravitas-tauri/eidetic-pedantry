import 'fake-indexeddb/auto'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { Event } from '../src/core/events'
import type { ExchangeRecord } from '../src/core/ports/SyncRecords'
import { defaultPreferences, type Preferences } from '../src/core/preferences'
import type { Settings } from '../src/core/storage'
import type { SettingChoices } from '../src/core/sync'
import { exchangeHistory } from '../src/core/sync/exchange'
import { canonicalPayloadBytes, readSyncEnvelope, syncCodec, writeSyncEnvelope } from '../src/infra/importExport/sync'
import { createSyncLock } from '../src/infra/storage/syncLock'
import { createIndexedDbStorage, purgeIndexedDbStorage, type IndexedDbStorage } from '../src/infra/storage/indexeddb'
import { makeLexeme, makeReview } from './fixtures'
import { memoryDrive, driveError } from './memory-drive'
import { memoryLocks } from './memory-locks'
import { memorySyncCollection } from './memory-sync'
import { repairStore } from './repair-store'
import { at, deck, noteWithCard, review, scheduler } from './restore-fixtures'

const shared = [deck('deck', 0), ...noteWithCard('n', 1), review('c', 'n', 3)]
const d = review('d', 'n', 5)
const e = review('e', 'n', 6)
const f = review('f', 'n', 7)
const word = { lexeme: makeLexeme({ lemma: 'oasis' }), version: '2026-10-01', inLexicon: true }
const theme = (value: Preferences['theme']): Settings => ({ preferences: { ...defaultPreferences(), theme: value } })

let sequence = 0
const locks = memoryLocks()
const opened: IndexedDbStorage[] = []
afterEach(() => {
  vi.restoreAllMocks()
  for (const storage of opened.splice(0)) storage.close()
})

type Collection = ReturnType<typeof memorySyncCollection>

/** One installation with its own store, exchanging through `collection` and allowed to add its history. */
async function device(collection: Collection, events: readonly Event[] = [], name?: string) {
  const result = await unjoined(collection, events, name)
  await join(result)
  return result
}

/** Confirm adding the account's existing history. */
const join = ({ storage, connection }: Pick<Device, 'storage' | 'connection'>) =>
  storage.syncRecords.updateExchange(connection, current => ({ ...current, joined: true }))

/** Connected, but nobody has confirmed adding the account's existing history. */
async function unjoined(collection: Collection, events: readonly Event[] = [], name = `sync-exchange-${++sequence}`) {
  const storage = await createIndexedDbStorage(scheduler, name)
  opened.push(storage)
  if (events.length) await storage.appendEvents(events)
  const connection = await storage.syncRecords.connect('account')
  const sync = collection(connection.installationId)
  const services = {
    sync, lock: createSyncLock(name, locks), records: storage.syncRecords, codec: syncCodec, scheduler,
    sources: { now: () => at(30), generate: () => `generated-${++sequence}` },
  }
  return {
    name, storage, connection, sync, services,
    exchange: (choices?: SettingChoices) => exchangeHistory(services, connection, choices),
    eventIds: async () => (await storage.readEvents()).map(event => event.id).sort(),
    record: async (): Promise<ExchangeRecord> => (await storage.syncRecords.read())!.exchange,
    writes: () => sync.create.mock.calls.length + sync.replace.mock.calls.length,
  }
}
type Device = Awaited<ReturnType<typeof unjoined>>

/** The same installation in a new process, with only what it stored. */
function restart(collection: Collection, { storage, name }: Device) {
  storage.close()
  return device(collection, [], name)
}

/** Lose the response to the next upload. It takes effect only when the returned function is called. */
function delayUpload({ sync }: Device, operation: 'create' | 'replace') {
  const create = sync.create.getMockImplementation()!
  const replace = sync.replace.getMockImplementation()!
  let land: () => Promise<unknown> = () => Promise.reject(new Error('Nothing was sent'))
  if (operation === 'create') {
    sync.create.mockImplementationOnce(async (...args) => {
      land = () => create(...args)
      return { kind: 'uncertain' }
    })
  } else {
    sync.replace.mockImplementationOnce(async (...args) => {
      land = () => replace(...args)
      return { kind: 'uncertain' }
    })
  }
  return () => land()
}

/** What is on the provider now, by owner. */
async function published(collection: Collection) {
  const reader = collection('inspector')
  const listing = await reader.enumerate()
  if (listing.kind !== 'ok') throw new Error(listing.kind)
  return Promise.all(listing.value.map(async ({ id, owner, revision }) => {
    const read = await reader.read(id)
    if (read.kind !== 'ok') throw new Error(read.kind)
    const { payload, publicationId } = readSyncEnvelope(read.value.contents)
    return { id, owner, revision, publicationId, events: payload.events.map(event => event.id), payload: new TextDecoder().decode(canonicalPayloadBytes(payload)) }
  }))
}

const ids = (...events: readonly Event[]) => events.map(event => event.id).sort()
const confirmed = { kind: 'confirmed', at: at(30) }

/** A device whose history is already published and confirmed. */
async function established(collection: Collection, events: readonly Event[] = shared) {
  const result = await device(collection, events)
  expect(await result.exchange()).toEqual(confirmed)
  result.sync.create.mockClear()
  return result
}

/** Run `action` once the phone's nth listing is taken, before it sees the result. */
function afterListing(phone: Device, nth: number, action: () => Promise<unknown>) {
  const enumerate = phone.sync.enumerate.getMockImplementation()!
  let listings = 0
  phone.sync.enumerate.mockImplementation(async () => {
    const listing = await enumerate()
    if (++listings === nth) await action()
    return listing
  })
}

const waits = ['first listing', 'copy read', 'upload', 'readback', 'final listing'] as const

/** Run `action` while the exchange waits at the given point. The provider has already done its part. */
function whileWaiting({ sync }: Device, wait: typeof waits[number], action: () => Promise<unknown>) {
  const method = wait === 'upload' ? 'create' : wait.endsWith('listing') ? 'enumerate' : 'read'
  // With one peer copy: list, read the peer, list again, create, read back, list.
  const nth = { 'first listing': 1, 'copy read': 1, upload: 1, readback: 2, 'final listing': 3 }[wait]
  const mock = sync[method] as ReturnType<typeof vi.fn<(...args: unknown[]) => Promise<unknown>>>
  const call = mock.getMockImplementation()!
  let calls = 0
  mock.mockImplementation(async (...args) => {
    const result = await call(...args)
    if (++calls === nth) await action()
    return result
  })
}

describe('publication', () => {
  it('records the operation first, then confirms its own copy', async () => {
    const collection = memorySyncCollection()
    const phone = await device(collection, shared)
    const create = phone.sync.create.getMockImplementation()!
    let before: ExchangeRecord | undefined
    phone.sync.create.mockImplementationOnce(async (...args) => {
      before = await phone.record()
      return create(...args)
    })
    expect(await phone.exchange()).toEqual(confirmed)
    const [copy] = await published(collection)
    expect(before).toEqual({ joined: true, observed: [], pending: { publicationId: copy!.publicationId } })
    expect(copy).toMatchObject({ owner: phone.connection.installationId, events: shared.map(event => event.id) })
    expect(await phone.record()).toEqual({
      joined: true, activeCopyId: copy!.id, lastConfirmedAt: at(30),
      observed: [{ id: copy!.id, owner: copy!.owner, revision: copy!.revision, holds: { eventIds: copy!.events, settingsRecordIds: [], settingKeys: [], savedLexemes: [] } }],
    })
  })

  it('replaces only its own copy and names it in the pending record', async () => {
    const collection = memorySyncCollection()
    const laptop = await established(collection)
    const phone = await established(collection)
    const before = await published(collection)
    await phone.storage.appendEvent(d)
    const replace = phone.sync.replace.getMockImplementation()!
    let pending: ExchangeRecord['pending']
    phone.sync.replace.mockImplementationOnce(async (...args) => {
      pending = (await phone.record()).pending
      return replace(...args)
    })
    expect(await phone.exchange()).toEqual(confirmed)
    const after = await published(collection)
    expect(after[0]).toEqual(before[0])
    expect(after[1]).toMatchObject({ id: before[1]!.id, owner: phone.connection.installationId, events: [...shared, d].map(event => event.id) })
    expect(pending).toEqual({ publicationId: after[1]!.publicationId, targetId: before[1]!.id })
    expect(phone.sync.create).not.toHaveBeenCalled()
    expect(laptop.writes()).toBe(0)
  })

  it.each<[string, (phone: Device) => Promise<unknown>, object]>([
    ['default settings records', phone => phone.storage.initializeSettings(), { settings: {}, savedLexemes: [] }],
    ['a saved lexeme', phone => phone.storage.lexiconStore.saveLexeme(word), { settings: {}, savedLexemes: [word] }],
    ['a setting without history', phone => phone.storage.writeSettings({ custom: 1 }), { settings: { custom: 1 }, savedLexemes: [] }],
  ])('publishes %s without any events', async (_, prepare, expected) => {
    const collection = memorySyncCollection()
    const phone = await device(collection)
    await prepare(phone)
    expect(await phone.exchange()).toEqual(confirmed)
    const [copy] = await published(collection)
    expect(JSON.parse(copy!.payload)).toMatchObject({ events: [], ...expected })
    expect(await phone.exchange()).toEqual(confirmed)
    expect(phone.writes()).toBe(1)
  })

  it('records what a peer gained when it has nothing to publish, so a later loss is noticed (example 28)', async () => {
    const collection = memorySyncCollection()
    const laptop = await established(collection)
    const phone = await established(collection, [...shared, d])
    expect(await laptop.exchange()).toEqual(confirmed)
    expect(await phone.exchange()).toEqual(confirmed)
    expect(phone.writes()).toBe(0)
    const copies = await published(collection)
    expect((await phone.record()).observed.map(({ id, revision, holds }) => ({ id, revision, events: holds.eventIds })))
      .toEqual(copies.map(({ id, revision, events }) => ({ id, revision, events })))

    const payload = { version: 2 as const, events: shared, settings: {}, settingsHistory: { version: 1 as const, records: [] }, savedLexemes: [] }
    const { installationId } = laptop.connection
    await laptop.sync.replace(copies[0]!.id, writeSyncEnvelope({ version: 1, installationId, publicationId: 'loss', payload }))
    expect(await phone.exchange()).toEqual({ kind: 'discoveryProblem', problem: { kind: 'regressed', copyIds: [copies[0]!.id] } })
  })

  it('confirms two empty sides without creating a copy (example 3)', async () => {
    const collection = memorySyncCollection()
    const phone = await device(collection)
    expect(await phone.exchange()).toEqual(confirmed)
    expect(phone.writes()).toBe(0)
    expect(await phone.record()).toEqual({ joined: true, observed: [], lastConfirmedAt: at(30) })
  })
})

describe('convergence', () => {
  it('keeps both first publications and brings every device to the same history (examples 23 and 24)', async () => {
    const collection = memorySyncCollection()
    const phone = await device(collection, [...shared, d])
    const laptop = await device(collection, [...shared, e])
    // Neither publishes until both have finished looking.
    let waiting = 0
    let release = () => {}
    const both = new Promise<void>(resolve => { release = resolve })
    for (const { sync } of [phone, laptop]) {
      const create = sync.create.getMockImplementation()!
      sync.create.mockImplementationOnce(async (...args) => {
        if (++waiting === 2) release()
        await both
        return create(...args)
      })
    }
    await Promise.all([phone.exchange(), laptop.exchange()])
    expect(phone.sync.create).toHaveBeenCalledOnce()
    expect(laptop.sync.create).toHaveBeenCalledOnce()

    const reader = await device(collection)
    expect(await reader.exchange()).toEqual(confirmed)
    expect(await reader.eventIds()).toEqual(ids(...shared, d, e))
    for (const original of [phone, laptop]) {
      await original.exchange()
      expect(await original.eventIds()).toEqual(ids(...shared, d, e))
    }
    const copies = await published(collection)
    expect(copies.map(copy => copy.owner)).toEqual(expect.arrayContaining([phone, laptop, reader].map(item => item.connection.installationId)))
    expect(copies).toHaveLength(3)
    expect(new Set(copies.map(copy => copy.payload)).size).toBe(1)

    for (const { sync } of [phone, laptop, reader]) { sync.create.mockClear(); sync.replace.mockClear() }
    for (const item of [reader, laptop, phone]) {
      expect(await item.exchange()).toEqual(confirmed)
      expect(item.writes()).toBe(0)
    }
    expect(await published(collection)).toEqual(copies)
  })

  it.each([
    ['before the publication (example 8)', 'before'],
    ['during the final checks (example 31)', 'after'],
  ])('merges again if a peer publishes %s', async (_, moment) => {
    const collection = memorySyncCollection()
    const laptop = await established(collection)
    const phone = await established(collection)
    await laptop.storage.appendEvent(d)
    await phone.storage.appendEvent(e)
    if (moment === 'before') afterListing(phone, 2, laptop.exchange)
    else {
      const replace = phone.sync.replace.getMockImplementation()!
      phone.sync.replace.mockImplementationOnce(async (...args) => {
        const result = await replace(...args)
        await laptop.exchange()
        return result
      })
    }
    expect(await phone.exchange()).toEqual(confirmed)
    expect(await phone.eventIds()).toEqual(ids(...shared, d, e))
    const own = (await published(collection)).find(copy => copy.owner === phone.connection.installationId)!
    expect(own.events).toEqual([...shared, d, e].map(event => event.id))
  })

  it('leaves the exchange unconfirmed while peers keep publishing, then includes them later', async () => {
    const collection = memorySyncCollection()
    const phone = await established(collection)
    await phone.storage.syncRecords.updateExchange(phone.connection, current => ({ ...current, lastConfirmedAt: at(20) }))
    const late = [d, e, f]
    await phone.storage.appendEvent(review('own', 'n', 8))
    // A new copy appears each time the phone publishes.
    const replace = phone.sync.replace.getMockImplementation()!
    phone.sync.replace.mockImplementation(async (...args) => {
      const result = await replace(...args)
      const peer = `peer-${late.length}`
      const payload = { version: 2 as const, events: [...shared, late.shift()!], settings: {}, settingsHistory: { version: 1 as const, records: [] }, savedLexemes: [] }
      await collection(peer).create('history', writeSyncEnvelope({ version: 1, installationId: peer, publicationId: peer, payload }))
      return result
    })
    expect(await phone.exchange()).toEqual({ kind: 'unconfirmed' })
    expect(phone.sync.replace).toHaveBeenCalledTimes(2)
    expect(await phone.record()).toMatchObject({ lastConfirmedAt: at(20), pending: undefined })

    phone.sync.replace.mockImplementation(replace)
    expect(await phone.exchange()).toEqual(confirmed)
    expect(await phone.eventIds()).toEqual(ids(...shared, d, e, review('own', 'n', 8)))
  })
})

describe('local changes during an exchange', () => {
  it('includes work saved before the commit', async () => {
    const collection = memorySyncCollection()
    await established(collection)
    const phone = await device(collection, shared)
    afterListing(phone, 1, () => phone.storage.appendEvent(d))
    expect(await phone.exchange()).toEqual(confirmed)
    expect(phone.sync.create).toHaveBeenCalledOnce()
    expect((await published(collection))[1]!.events).toContain('d')
  })

  it('publishes again for work saved during the final checks', async () => {
    const collection = memorySyncCollection()
    const phone = await device(collection, shared)
    const read = phone.sync.read.getMockImplementation()!
    phone.sync.read.mockImplementationOnce(async id => {
      await phone.storage.appendEvent(d)
      return read(id)
    })
    expect(await phone.exchange()).toEqual(confirmed)
    expect(phone.sync.create).toHaveBeenCalledOnce()
    expect(phone.sync.replace).toHaveBeenCalledOnce()
    expect((await published(collection))[0]!.events).toContain('d')
  })

  it('stays unconfirmed if work arrives between the final capture and commit', async () => {
    const collection = memorySyncCollection()
    const phone = await established(collection)
    await phone.storage.syncRecords.updateExchange(phone.connection, current => ({ ...current, lastConfirmedAt: at(20) }))
    const { capture } = phone.storage.syncRecords
    let extra = 0
    let captures = 0
    vi.spyOn(phone.storage.syncRecords, 'capture').mockImplementation(async () => {
      const result = await capture()
      // The second capture of each attempt is the final one.
      if (++captures % 2 === 0) await phone.storage.appendEvent(review(`late-${++extra}`, 'n', 10 + extra))
      return result
    })
    expect(await phone.exchange()).toEqual({ kind: 'unconfirmed' })
    expect((await phone.record()).lastConfirmedAt).toBe(at(20))
    expect(await phone.eventIds()).toEqual(ids(...shared, review('late-1', 'n', 11), review('late-2', 'n', 12)))
  })
})

describe('failed and uncertain writes', () => {
  it.each(['rejected', 'unavailable', 'storageFull'] as const)('clears a %s publication so it can be retried', async kind => {
    const collection = memorySyncCollection()
    const phone = await device(collection, shared)
    phone.sync.create.mockResolvedValueOnce({ kind })
    expect(await phone.exchange()).toEqual({ kind })
    expect(await phone.record()).toEqual({ joined: true, observed: [] })
    expect(await phone.exchange()).toEqual(confirmed)
    expect(await published(collection)).toHaveLength(1)
  })

  it('never confirms a readback that differs from what was sent', async () => {
    const collection = memorySyncCollection()
    const phone = await established(collection)
    const stale = await phone.sync.read((await phone.record()).activeCopyId!)
    const before = await phone.record()
    await phone.storage.appendEvent(d)
    const replace = phone.sync.replace.getMockImplementation()!
    phone.sync.replace.mockImplementationOnce(async (...args) => {
      const result = await replace(...args)
      phone.sync.read.mockResolvedValueOnce(stale)
      return result
    })
    expect(await phone.exchange()).toEqual({ kind: 'unconfirmed' })
    expect(await phone.record()).toEqual({ ...before, pending: { publicationId: expect.any(String), targetId: before.activeCopyId } })
  })

  it.each(['unavailable', 'incomplete'] as const)('keeps a first publication pending if its readback is %s', async kind => {
    const collection = memorySyncCollection()
    const phone = await device(collection, shared)
    phone.sync.read.mockResolvedValueOnce({ kind })
    expect(await phone.exchange()).toEqual({ kind })
    const [copy] = await published(collection)
    expect(await phone.record()).toEqual({ joined: true, observed: [], pending: { publicationId: copy!.publicationId } })
    expect(await phone.exchange()).toEqual(confirmed)
    expect(phone.writes()).toBe(1)
  })

  it.each(['unavailable', 'incomplete'] as const)('keeps additions but not success if the final listing is %s', async kind => {
    const collection = memorySyncCollection()
    await established(collection, [...shared, d])
    const phone = await device(collection, shared)
    const create = phone.sync.create.getMockImplementation()!
    phone.sync.create.mockImplementationOnce(async (...args) => {
      phone.sync.enumerate.mockResolvedValueOnce({ kind })
      return create(...args)
    })
    expect(await phone.exchange()).toEqual({ kind })
    expect(await phone.eventIds()).toEqual(ids(...shared, d))
    const record = await phone.record()
    expect(record).toMatchObject({ activeCopyId: 'copy-2', pending: undefined })
    expect(record.lastConfirmedAt).toBeUndefined()
    expect(await phone.exchange()).toEqual(confirmed)
    expect(phone.writes()).toBe(1)
  })

  it('uploads nothing if local storage is full (example 10)', async () => {
    const collection = memorySyncCollection()
    await established(collection, [...shared, d])
    const phone = await device(collection, shared)
    vi.spyOn(IDBObjectStore.prototype, 'add').mockImplementationOnce(() => { throw new DOMException('Full', 'QuotaExceededError') })
    await expect(phone.exchange()).rejects.toMatchObject({ name: 'QuotaExceededError' })
    expect(phone.writes()).toBe(0)
    expect(await phone.eventIds()).toEqual(ids(...shared))
    expect(await phone.record()).toEqual({ joined: true, observed: [] })
  })
})

describe('recovering a pending publication', () => {
  it.each(['create', 'replace'] as const)('recognises a %s that took effect and uploads nothing again (example 9)', async operation => {
    const collection = memorySyncCollection()
    const phone = operation === 'create' ? await device(collection, shared) : await established(collection)
    await phone.storage.appendEvent(d)
    const land = delayUpload(phone, operation)
    expect(await phone.exchange()).toEqual({ kind: 'unconfirmed' })
    await land()
    const [copy] = await published(collection)
    expect((await phone.record()).pending?.publicationId).toBe(copy!.publicationId)

    const restarted = await restart(collection, phone)
    expect(await restarted.exchange()).toEqual(confirmed)
    expect(restarted.writes()).toBe(0)
    expect(await published(collection)).toEqual([copy])
    expect(await restarted.eventIds()).toEqual(ids(...shared, d))
    expect(await restarted.record()).toMatchObject({ activeCopyId: copy!.id, pending: undefined, observed: [{ id: copy!.id, revision: copy!.revision }] })

    // The recovered copy is an ordinary target again.
    await restarted.storage.appendEvent(e)
    expect(await restarted.exchange()).toEqual(confirmed)
    expect(await published(collection)).toMatchObject([{ id: copy!.id, events: [...shared, d, e].map(event => event.id) }])
  })

  it('keeps newer work when an old replacement arrives after it (example 26)', async () => {
    const collection = memorySyncCollection()
    const phone = await established(collection)
    await phone.storage.appendEvent(e)
    const land = delayUpload(phone, 'replace')
    expect(await phone.exchange()).toEqual({ kind: 'unconfirmed' })

    const restarted = await restart(collection, phone)
    await restarted.storage.appendEvent(f)
    expect(await restarted.exchange()).toEqual(confirmed)
    expect(restarted.sync.replace).not.toHaveBeenCalled()
    expect(await restarted.record()).toMatchObject({ activeCopyId: 'copy-2', pending: undefined })

    await land()
    expect((await published(collection)).map(copy => copy.events)).toEqual([[...shared, e], [...shared, e, f]].map(events => events.map(event => event.id)))
    expect(await restarted.exchange()).toEqual(confirmed)
    expect(restarted.writes()).toBe(1)
    const reader = await device(collection)
    expect(await reader.exchange()).toEqual(confirmed)
    for (const item of [restarted, reader]) expect(await item.eventIds()).toEqual(ids(...shared, e, f))

    // Later work still avoids the retired copy.
    await restarted.storage.appendEvent(d)
    expect(await restarted.exchange()).toEqual(confirmed)
    expect(restarted.sync.replace.mock.calls.map(([id]) => id)).toEqual(['copy-2'])
  })

  it('merges again if the old replacement arrives during recovery', async () => {
    const collection = memorySyncCollection()
    const phone = await established(collection)
    await phone.storage.appendEvent(e)
    const land = delayUpload(phone, 'replace')
    await phone.exchange()
    await phone.storage.appendEvent(f)
    const create = phone.sync.create.getMockImplementation()!
    phone.sync.create.mockImplementationOnce(async (...args) => {
      await land()
      return create(...args)
    })
    expect(await phone.exchange()).toEqual(confirmed)
    expect(phone.sync.create).toHaveBeenCalledOnce()
    expect((await published(collection)).map(copy => copy.events.length)).toEqual([shared.length + 1, shared.length + 2])
    expect(await phone.record()).toMatchObject({ activeCopyId: 'copy-2' })
  })

  it('treats an unseen first creation as unconfirmed, and accepts it if it arrives later', async () => {
    const collection = memorySyncCollection()
    const phone = await device(collection, shared)
    const land = delayUpload(phone, 'create')
    expect(await phone.exchange()).toEqual({ kind: 'unconfirmed' })
    expect(await phone.exchange()).toEqual(confirmed)
    expect(await phone.record()).toMatchObject({ activeCopyId: 'copy-1', pending: undefined })

    await land()
    expect(await phone.exchange()).toEqual(confirmed)
    expect(phone.writes()).toBe(2)
    expect(await phone.record()).toMatchObject({ activeCopyId: 'copy-1', observed: [{ id: 'copy-1' }, { id: 'copy-2' }] })
    expect(await phone.eventIds()).toEqual(ids(...shared))
  })

  it('recovers when the process ends before the upload is sent', async () => {
    const collection = memorySyncCollection()
    const phone = await established(collection)
    await phone.storage.appendEvent(d)
    phone.sync.replace.mockRejectedValueOnce(new Error('Process ended'))
    await expect(phone.exchange()).rejects.toThrow('Process ended')
    const restarted = await restart(collection, phone)
    expect(await restarted.exchange()).toEqual(confirmed)
    expect((await published(collection)).map(copy => copy.events.length)).toEqual([shared.length, shared.length + 1])
  })

  it('retires every uncertain target, and keeps it retired if the new copy is refused', async () => {
    const collection = memorySyncCollection()
    const phone = await established(collection)
    await phone.storage.appendEvent(d)
    delayUpload(phone, 'replace')
    await phone.exchange()
    const first = (await phone.record()).pending!
    delayUpload(phone, 'create')
    expect(await phone.exchange()).toEqual({ kind: 'unconfirmed' })
    const second = (await phone.record()).pending!
    expect(second).toEqual({ publicationId: expect.any(String) })
    expect(second.publicationId).not.toBe(first.publicationId)

    phone.sync.create.mockResolvedValueOnce({ kind: 'rejected' })
    expect(await phone.exchange()).toEqual({ kind: 'rejected' })
    const record = await phone.record()
    expect(record).toMatchObject({ activeCopyId: undefined, pending: undefined, observed: [{ id: 'copy-1' }] })
    expect(await phone.exchange()).toEqual(confirmed)
    expect(phone.sync.replace).toHaveBeenCalledOnce()
    expect(await phone.record()).toMatchObject({ activeCopyId: 'copy-2' })
  })

  it('replaces a recovered copy that holds less than was sent', async () => {
    const collection = memorySyncCollection()
    const phone = await device(collection, [...shared, d])
    delayUpload(phone, 'create')
    await phone.exchange()
    const { publicationId } = (await phone.record()).pending!
    const payload = { version: 2 as const, events: shared, settings: {}, settingsHistory: { version: 1 as const, records: [] }, savedLexemes: [] }
    await collection(phone.connection.installationId).create('history', writeSyncEnvelope({ version: 1, installationId: phone.connection.installationId, publicationId, payload }))
    expect(await phone.exchange()).toEqual(confirmed)
    expect(await published(collection)).toMatchObject([{ id: 'copy-1', events: [...shared, d].map(event => event.id) }])
  })

  it('never adopts another installation\'s copy', async () => {
    const collection = memorySyncCollection()
    const phone = await device(collection, shared)
    delayUpload(phone, 'create')
    await phone.exchange()
    const { publicationId } = (await phone.record()).pending!
    const payload = { version: 2 as const, events: shared, settings: {}, settingsHistory: { version: 1 as const, records: [] }, savedLexemes: [] }
    await collection('peer').create('history', writeSyncEnvelope({ version: 1, installationId: 'peer', publicationId, payload }))
    expect(await phone.exchange()).toEqual(confirmed)
    expect(await phone.record()).toMatchObject({ activeCopyId: 'copy-2' })
  })

  it.each<[string, object, (phone: Device, collection: Collection) => Promise<unknown>]>([
    ['the provider is unavailable', { kind: 'unavailable' }, async phone => phone.sync.enumerate.mockResolvedValueOnce({ kind: 'unavailable' })],
    ['the established target disappeared', { kind: 'discoveryProblem', problem: { kind: 'missing', copyIds: ['copy-1'] } },
      async phone => phone.sync.enumerate.mockResolvedValueOnce({ kind: 'ok', value: [] })],
    ['the histories conflict', { kind: 'mergeProblem' }, async (_, collection) => {
      const conflicting = { ...d, review: makeReview({ id: 'd-r', cardId: 'n-card', timestamp: at(5), grade: 'again' }) } as Event
      const payload = { version: 2 as const, events: [...shared, conflicting], settings: {}, settingsHistory: { version: 1 as const, records: [] }, savedLexemes: [] }
      await collection('peer').create('history', writeSyncEnvelope({ version: 1, installationId: 'peer', publicationId: 'peer', payload }))
    }],
  ])('keeps the pending record if %s', async (_, expected, prepare) => {
    const collection = memorySyncCollection()
    const phone = await established(collection)
    await phone.storage.appendEvent(d)
    delayUpload(phone, 'replace')
    await phone.exchange()
    const record = await phone.record()
    await prepare(phone, collection)
    expect(await phone.exchange()).toMatchObject(expected)
    expect(phone.writes()).toBe(1)
    expect(await phone.record()).toEqual(record)
  })

  it('keeps the pending record if the recovery commit fails', async () => {
    const collection = memorySyncCollection()
    const phone = await established(collection)
    await phone.storage.appendEvent(d)
    delayUpload(phone, 'replace')
    await phone.exchange()
    const record = await phone.record()
    vi.spyOn(phone.storage.syncRecords, 'commit').mockRejectedValueOnce(new DOMException('Full', 'QuotaExceededError'))
    await expect(phone.exchange()).rejects.toMatchObject({ name: 'QuotaExceededError' })
    expect(phone.writes()).toBe(1)
    expect(await phone.record()).toEqual(record)
    expect(await phone.exchange()).toEqual(confirmed)
  })
})

describe('exchanging through Drive', () => {
  /** Devices that use the Drive adapter, and a way to answer a phone's next contents upload differently. */
  function driveCollection() {
    const drive = memoryDrive()
    const connections = new Map<string, ReturnType<typeof drive.connect>>()
    const collection = ((owner: string) => {
      const connected = drive.connect(owner)
      connections.set(owner, connected)
      const { enumerate, read, create, replace } = connected.sync
      return { enumerate: vi.fn(enumerate), read: vi.fn(read), create: vi.fn(create), replace: vi.fn(replace) }
    }) satisfies Collection
    function onUpload({ connection }: Device, answer: (land: () => Promise<Response>) => Promise<Response>) {
      const { fetch, respond } = connections.get(connection.installationId)!
      let answered = false
      fetch.mockImplementation((url, init) => {
        if (init.method !== 'PUT' || answered) return respond(url, init)
        answered = true
        return answer(() => respond(url, init))
      })
    }
    return { collection, onUpload }
  }

  it('brings two first publications and a new device to the same history (example 23)', async () => {
    const { collection } = driveCollection()
    const phone = await device(collection, [...shared, d])
    const laptop = await device(collection, [...shared, e])
    await Promise.all([phone.exchange(), laptop.exchange()])
    const fresh = await device(collection)
    for (const each of [phone, laptop, fresh]) {
      expect(await each.exchange()).toEqual(confirmed)
      expect(await each.eventIds()).toEqual(ids(...shared, d, e))
    }
    expect(await published(collection)).toHaveLength(3)
  })

  it('keeps one copy of the work when the response to an accepted upload is lost (example 9)', async () => {
    const { collection, onUpload } = driveCollection()
    const phone = await device(collection, shared)
    onUpload(phone, async land => {
      await land()
      throw new TypeError('dropped')
    })
    expect(await phone.exchange()).toEqual({ kind: 'unconfirmed' })
    expect((await phone.record()).lastConfirmedAt).toBeUndefined()
    expect(await phone.exchange()).toEqual(confirmed)
    expect(phone.writes()).toBe(1)
    expect(await published(collection)).toMatchObject([{ events: shared.map(event => event.id) }])
  })

  it('keeps local work and can retry after Drive runs out of space (example 10)', async () => {
    const { collection, onUpload } = driveCollection()
    const phone = await established(collection)
    const { lastConfirmedAt } = await phone.record()
    await phone.storage.appendEvents([d])
    onUpload(phone, async () => driveError(403, 'storageQuotaExceeded'))
    expect(await phone.exchange()).toEqual({ kind: 'storageFull' })
    expect(await phone.record()).toMatchObject({ lastConfirmedAt })
    expect((await phone.record()).pending).toBeUndefined()
    expect(await phone.eventIds()).toEqual(ids(...shared, d))
    expect(await phone.exchange()).toEqual(confirmed)
    expect(phone.sync.create).not.toHaveBeenCalled()
  })

  it('keeps newer work when an old upload lands late (example 26)', async () => {
    const { collection, onUpload } = driveCollection()
    const phone = await established(collection)
    await phone.storage.appendEvents([d])
    let land: () => Promise<unknown> = () => Promise.reject(new Error('Nothing was sent'))
    onUpload(phone, async send => {
      land = send
      throw new DOMException('Timed out', 'TimeoutError')
    })
    expect(await phone.exchange()).toEqual({ kind: 'unconfirmed' })
    await phone.storage.appendEvents([f])
    expect(await phone.exchange()).toEqual(confirmed)
    await land()
    expect(await phone.exchange()).toEqual(confirmed)
    expect(await phone.eventIds()).toEqual(ids(...shared, d, f))
    expect((await published(collection)).map(copy => [...copy.events].sort())).toEqual([ids(...shared, d), ids(...shared, d, f)])
  })
})

describe('stopping before either side is written', () => {
  it('identifies copies that cannot be merged (example 7)', async () => {
    const collection = memorySyncCollection()
    await established(collection, [...shared, d])
    const phone = await device(collection, [...shared, { ...d, review: makeReview({ id: 'd-r', cardId: 'n-card', timestamp: at(5), grade: 'again' }) } as Event])
    expect(await phone.exchange()).toMatchObject({
      kind: 'mergeProblem', copyIds: ['copy-1'], problem: { kind: 'events', problem: { kind: 'conflict', sources: [0, 1] } },
    })
    expect(phone.writes()).toBe(0)
    expect(await phone.record()).toEqual({ joined: true, observed: [] })
  })

  it('reports an established copy that disappeared (example 4)', async () => {
    const phone = await established(memorySyncCollection())
    phone.sync.enumerate.mockResolvedValue({ kind: 'ok', value: [] })
    expect(await phone.exchange()).toEqual({ kind: 'discoveryProblem', problem: { kind: 'missing', copyIds: ['copy-1'] } })
    expect(phone.writes()).toBe(0)
  })

  it('asks once about different themes and publishes the decision (example 14)', async () => {
    const collection = memorySyncCollection()
    const laptop = await device(collection, shared)
    await laptop.storage.initializeSettings()
    // Light is the default, so only a change back to it counts as a choice.
    for (const value of ['dark', 'light'] as const) await laptop.storage.writeSettings(theme(value))
    expect(await laptop.exchange()).toEqual(confirmed)
    const phone = await device(collection, shared)
    await phone.storage.initializeSettings()
    await phone.storage.writeSettings(theme('dark'))
    const before = await phone.storage.syncRecords.capture()

    const question = await phone.exchange()
    if (question.kind !== 'choices') throw new Error(`Unexpected ${question.kind}`)
    expect(phone.writes()).toBe(0)
    expect(await phone.storage.syncRecords.capture()).toEqual(before)

    const light = question.conflicts[0]!.options.find(option => option.value === 'light')!
    expect(await phone.exchange({ basis: question.basis, optionIds: [light.id] })).toEqual(confirmed)
    expect(await laptop.exchange()).toEqual(confirmed)
    expect(await phone.exchange()).toEqual(confirmed)
    for (const { storage } of [phone, laptop]) expect(await storage.readSettings()).toMatchObject(theme('light'))
    expect(new Set((await published(collection)).map(copy => copy.payload)).size).toBe(1)
  })
})

describe('a removed or different connection', () => {
  it('makes no contact for a connection the store does not hold', async () => {
    const phone = await device(memorySyncCollection(), shared)
    expect(await exchangeHistory(phone.services, { ...phone.connection, accountId: 'other' })).toEqual({ kind: 'disconnected' })
    expect(phone.sync.enumerate).not.toHaveBeenCalled()
  })

  it('stops if the connection is replaced after publishing', async () => {
    let replacement: IndexedDbStorage | undefined
    const phone = await device(memorySyncCollection(), shared)
    const create = phone.sync.create.getMockImplementation()!
    phone.sync.create.mockImplementationOnce(async (...args) => {
      const result = await create(...args)
      phone.storage.close()
      await purgeIndexedDbStorage(() => {}, phone.name)
      const fresh = await createIndexedDbStorage(scheduler, phone.name)
      opened.push(fresh)
      await fresh.syncRecords.connect('account')
      phone.services.records = fresh.syncRecords
      replacement = fresh
      return result
    })
    // The open exchange still uses the closed store, which rejects. A new one sees another identity.
    await expect(phone.exchange()).rejects.toThrow()
    expect(await phone.exchange()).toEqual({ kind: 'disconnected' })
    expect(await replacement!.readEvents()).toEqual([])
    expect((await replacement!.syncRecords.read())!.exchange).toEqual({ observed: [] })
  })
})

describe('joining existing history', () => {
  it('asks before reading anything, and declining leaves both sides untouched (example 11)', async () => {
    const collection = memorySyncCollection()
    await established(collection)
    const before = await published(collection)
    const phone = await unjoined(collection, [deck('other', 0)])
    for (let request = 0; request < 2; request++) expect(await phone.exchange()).toEqual({ kind: 'joinUnconfirmed' })
    expect(phone.sync.read).not.toHaveBeenCalled()
    expect(await phone.record()).toEqual({ observed: [] })

    expect(await phone.storage.syncRecords.declineJoin(phone.connection)).toBe(true)
    expect(await phone.storage.syncRecords.read()).toBeUndefined()
    expect(await phone.exchange()).toEqual({ kind: 'disconnected' })
    expect(await phone.eventIds()).toEqual(['other'])
    expect(phone.writes()).toBe(0)
    expect(await published(collection)).toEqual(before)
  })

  it('does not ask again after a failed exchange or a restart', async () => {
    const collection = memorySyncCollection()
    await established(collection, [...shared, d])
    const phone = await device(collection, shared)
    phone.sync.enumerate.mockResolvedValueOnce({ kind: 'unavailable' })
    expect(await phone.exchange()).toEqual({ kind: 'unavailable' })
    phone.storage.close()
    const restarted = await unjoined(collection, [], phone.name)
    expect(await restarted.exchange()).toEqual(confirmed)
    expect(await restarted.eventIds()).toEqual(ids(...shared, d))
  })

  it('joins an empty account without asking, and later receives what others publish there', async () => {
    const collection = memorySyncCollection()
    const phone = await unjoined(collection)
    expect(await phone.exchange()).toEqual(confirmed)
    await established(collection)
    expect(await phone.exchange()).toEqual(confirmed)
    expect(await phone.eventIds()).toEqual(ids(...shared))
  })

  it('does not ask about a copy published during the first exchange of an empty account (example 23)', async () => {
    const collection = memorySyncCollection()
    const phone = await unjoined(collection, [...shared, d])
    const laptop = await unjoined(collection, [...shared, e])
    afterListing(phone, 1, () => laptop.exchange())
    expect(await phone.exchange()).toEqual(confirmed)
    expect(await phone.eventIds()).toEqual(ids(...shared, d, e))
  })

  it('cannot decline once joined, even from a window that is still asking', async () => {
    const collection = memorySyncCollection()
    await established(collection)
    const asking = await unjoined(collection)
    expect(await asking.exchange()).toEqual({ kind: 'joinUnconfirmed' })
    const other = await unjoined(collection, [], asking.name)
    await join(other)
    expect(await other.exchange()).toEqual(confirmed)
    const before = await other.storage.syncRecords.read()
    expect(await asking.storage.syncRecords.declineJoin(asking.connection)).toBe(false)
    expect(await other.storage.syncRecords.read()).toEqual(before)
  })
})

describe('removing local data', () => {
  it.each(waits.flatMap(wait => [[wait, 'this window'], [wait, 'another window']] as const))(
    'stays empty and disconnected if removed during the %s from %s (examples 11, 29 and 30)', async (wait, from) => {
      const collection = memorySyncCollection()
      await established(collection, [...shared, d])
      const phone = await device(collection, [...shared, e])
      const removed = vi.fn()
      whileWaiting(phone, wait, async () => {
        if (from === 'this window') phone.storage.close()
        await purgeIndexedDbStorage(() => {}, phone.name)
        removed()
      })
      await expect(phone.exchange()).rejects.toThrow()
      expect(removed).toHaveBeenCalledOnce()
      expect(phone.writes()).toBe(['upload', 'readback', 'final listing'].includes(wait) ? 1 : 0)

      const fresh = await createIndexedDbStorage(scheduler, phone.name)
      expect(await fresh.readEvents()).toEqual([])
      expect(await fresh.syncRecords.read()).toBeUndefined()
      fresh.close()

      const before = await published(collection)
      const rejoined = await unjoined(collection, [], phone.name)
      expect(rejoined.connection.installationId).not.toBe(phone.connection.installationId)
      expect(await rejoined.exchange()).toEqual({ kind: 'joinUnconfirmed' })
      expect(await rejoined.eventIds()).toEqual([])
      await join(rejoined)
      expect(await rejoined.exchange()).toEqual(confirmed)
      expect(await rejoined.eventIds()).toEqual(ids(...shared, d, ...(before.length > 1 ? [e] : [])))
      const after = await published(collection)
      expect(after.slice(0, before.length)).toEqual(before)
      expect(after.slice(before.length)).toMatchObject([{ owner: rejoined.connection.installationId }])
    })

  it('keeps the connection and pending changes if removal fails (example 33)', async () => {
    const collection = memorySyncCollection()
    const phone = await established(collection)
    await phone.storage.appendEvent(d)
    delayUpload(phone, 'replace')
    expect(await phone.exchange()).toEqual({ kind: 'unconfirmed' })
    const before = await phone.storage.syncRecords.capture()
    phone.storage.close()
    const error = new DOMException('Deletion failed', 'UnknownError')
    vi.spyOn(indexedDB, 'deleteDatabase').mockImplementationOnce(() => {
      const request = { error, onerror: null } as unknown as IDBOpenDBRequest
      queueMicrotask(() => request.onerror?.call(request, new globalThis.Event('error')))
      return request
    })
    await expect(purgeIndexedDbStorage(() => {}, phone.name)).rejects.toBe(error)

    const reopened = await unjoined(collection, [], phone.name)
    expect(await reopened.storage.syncRecords.capture()).toEqual(before)
    expect(before!.exchange.pending).toBeDefined()
    expect(await reopened.exchange()).toEqual(confirmed)
    expect((await published(collection)).map(copy => copy.events)).toContainEqual([...shared, d].map(event => event.id))
  })
})

describe('repaired local data', () => {
  const contacts = ({ sync }: Device) => Object.values(sync).reduce((total, call) => total + call.mock.calls.length, 0)
  const repaired = { kind: 'repaired' }

  it('keeps a removed event out after a reload, without contacting the provider (example 12)', async () => {
    const collection = memorySyncCollection()
    const phone = await established(collection, [...shared, d])
    await repairStore(phone.name, ['d'])
    const restarted = await restart(collection, phone)
    const [remote, record] = [await published(collection), await restarted.record()]

    expect(await restarted.exchange()).toEqual(repaired)
    expect(contacts(restarted)).toBe(0)
    expect(await restarted.eventIds()).toEqual(ids(...shared))
    expect(await restarted.record()).toEqual(record)
    expect(await published(collection)).toEqual(remote)

    await restarted.storage.appendEvent(e)
    expect(await restarted.eventIds()).toEqual(ids(...shared, e))
    const laptop = await device(collection)
    expect(await laptop.exchange()).toEqual(confirmed)
    expect(await laptop.eventIds()).toEqual(ids(...shared, d))
  })

  it('blocks later connections until local data is removed (example 34)', async () => {
    const collection = memorySyncCollection()
    await established(collection, [...shared, d])
    const name = `sync-exchange-${++sequence}`
    const offline = await createIndexedDbStorage(scheduler, name)
    await offline.appendEvents([...shared, d])
    offline.close()
    await repairStore(name, ['d'])

    const phone = await unjoined(collection, [], name)
    expect(await phone.exchange()).toEqual(repaired)
    expect(await phone.storage.syncRecords.declineJoin(phone.connection)).toBe(true)
    const again = await unjoined(collection, [], name)
    expect(again.connection.installationId).not.toBe(phone.connection.installationId)
    expect(await again.exchange()).toEqual(repaired)
    await join(again)
    expect(await again.exchange()).toEqual(repaired)
    expect(contacts(phone) + contacts(again)).toBe(0)
    expect(await again.eventIds()).toEqual(ids(...shared))

    phone.storage.close()
    again.storage.close()
    await purgeIndexedDbStorage(() => {}, name)
    const fresh = await unjoined(collection, [], name)
    expect(await fresh.exchange()).toEqual({ kind: 'joinUnconfirmed' })
  })

  it.each(waits)('never returns a removed event if repaired during the %s (example 35)', async wait => {
    const collection = memorySyncCollection()
    await established(collection, [...shared, d])
    const phone = await device(collection, [...shared, e])
    whileWaiting(phone, wait, () => repairStore(phone.name, ['c']))
    expect(await phone.exchange()).toEqual(repaired)
    const sent = ['upload', 'readback', 'final listing'].includes(wait)
    expect(phone.writes()).toBe(sent ? 1 : 0)
    const kept = ids(...shared.filter(event => event.id !== 'c'), e, ...(sent ? [d] : []))
    expect(await phone.eventIds()).toEqual(kept)
    expect((await phone.record()).lastConfirmedAt).toBeUndefined()

    const restarted = await restart(collection, phone)
    expect(await restarted.exchange()).toEqual(repaired)
    expect(contacts(restarted)).toBe(0)
    expect(await restarted.eventIds()).toEqual(kept)
  })

  it.each(waits)('reports the repair if it restores a damaged log during the %s', async wait => {
    const collection = memorySyncCollection()
    await established(collection, [...shared, d])
    const phone = await device(collection, [...shared, e])
    const damaged = { ...e, id: 'damaged', type: 'unsupported' }
    whileWaiting(phone, wait, () => repairStore(phone.name, [], {
      finish: transaction => { transaction.objectStore('events').add(damaged) },
    }))
    expect(await phone.exchange()).toEqual(repaired)
    expect(await phone.storage.readEvents()).toContainEqual(damaged)
  })

  it.each<[string, Parameters<typeof repairStore>[2]]>([
    ['it fails after setting the block', { finish: () => { throw new Error('stop') } }],
    ['it does not cover the sync records', { stores: ['events'] }],
  ])('leaves events and sync as they were if a repair is abandoned because %s', async (_, options) => {
    const collection = memorySyncCollection()
    const phone = await established(collection, [...shared, d])
    const before = await phone.storage.syncRecords.capture()
    await expect(repairStore(phone.name, ['d'], options)).rejects.toThrow()
    const restarted = await restart(collection, phone)
    expect(await restarted.storage.syncRecords.capture()).toEqual(before)
    expect(await restarted.exchange()).toEqual(confirmed)
  })
})

describe('two windows sharing one store (example 25)', () => {
  /** Hold the next upload until released. `started` resolves once it has been requested. */
  function holdUpload({ sync }: Device) {
    const create = sync.create.getMockImplementation()!
    let release = () => {}
    const released = new Promise<void>(resolve => { release = resolve })
    const started = new Promise<void>(resolve => {
      sync.create.mockImplementationOnce(async (...args) => {
        resolve()
        await released
        return create(...args)
      })
    })
    return { started, release }
  }

  it('reports busy at once, saves local work immediately and never queues the second request', async () => {
    const collection = memorySyncCollection()
    const first = await device(collection, shared)
    const second = await device(collection, [], first.name)
    expect(second.connection).toEqual(first.connection)
    const upload = holdUpload(first)
    const running = first.exchange()
    await upload.started
    const record = await first.record()

    expect(await second.exchange()).toEqual({ kind: 'busy' })
    expect(await first.exchange()).toEqual({ kind: 'busy' })
    expect(second.sync.enumerate).not.toHaveBeenCalled()
    expect(await second.record()).toEqual(record)
    await second.storage.appendEvent(d)
    expect(await first.eventIds()).toEqual(ids(...shared, d))

    upload.release()
    expect(await running).toEqual(confirmed)
    expect(second.sync.enumerate).not.toHaveBeenCalled()
    expect(await published(collection)).toMatchObject([{ events: [...shared, d].map(event => event.id) }])
    expect(await second.exchange()).toEqual(confirmed)
    expect(second.writes()).toBe(0)
  })

  it('does not hold up a different store', async () => {
    const collection = memorySyncCollection()
    const phone = await device(collection, shared)
    const laptop = await device(collection, shared)
    const upload = holdUpload(phone)
    const running = phone.exchange()
    await upload.started
    expect(await laptop.exchange()).toEqual(confirmed)
    upload.release()
    expect(await running).toEqual(confirmed)
  })

  it.each<[string, (window: Device) => unknown, (result: Promise<unknown>) => Promise<unknown>]>([
    ['a reported failure', ({ sync }) => sync.enumerate.mockResolvedValueOnce({ kind: 'unavailable' }), result => expect(result).resolves.toEqual({ kind: 'unavailable' })],
    ['a provider exception', ({ sync }) => sync.enumerate.mockRejectedValueOnce(new Error('stop')), result => expect(result).rejects.toThrow('stop')],
    ['its storage closing', ({ storage }) => storage.close(), result => expect(result).rejects.toThrow()],
  ])('lets the other window exchange after %s', async (_, fail, check) => {
    const collection = memorySyncCollection()
    const first = await device(collection, shared)
    const second = await device(collection, [], first.name)
    fail(first)
    await check(first.exchange())
    expect(await second.exchange()).toEqual(confirmed)
  })

  it('starts nothing without exclusion', async () => {
    const collection = memorySyncCollection()
    const phone = await device(collection, shared)
    const before = await phone.storage.syncRecords.capture()
    const lock = { tryRun: async () => ({ kind: 'exclusionUnavailable' as const }) }
    expect(await exchangeHistory({ ...phone.services, lock }, phone.connection)).toEqual({ kind: 'exclusionUnavailable' })
    expect(phone.sync.enumerate).not.toHaveBeenCalled()
    expect(await phone.storage.syncRecords.capture()).toEqual(before)
  })
})
