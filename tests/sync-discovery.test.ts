import { describe, expect, it } from 'vitest'
import type { SyncWriteResult } from '../src/core/ports/Sync'
import type { ExchangeRecord } from '../src/core/ports/SyncRecords'
import { planMerge, type PortableHistory } from '../src/core/sync'
import { discoverCopies, type Discovery } from '../src/core/sync/discovery'
import { readSyncEnvelope, writeSyncEnvelope } from '../src/infra/importExport/sync'
import { makeLexeme } from './fixtures'
import { memorySyncCollection } from './memory-sync'
import { at, deck, noteWithCard, review, scheduler } from './restore-fixtures'

const base = [deck('deck', 0), ...noteWithCard('n', 1)]
const empty: PortableHistory = { events: [], settings: {}, settingsHistory: { version: 1, records: [] }, savedLexemes: [] }
const word = (version: string) => ({ lexeme: makeLexeme({ lemma: 'oasis' }), version, inLexicon: true })
const full: PortableHistory = {
  events: [...base, review('b', 'n', 5)], settings: { custom: 1 }, savedLexemes: [word('2026-10-01')],
  settingsHistory: { version: 1, records: [{ id: 'record', timestamp: at(2), kind: 'entry', data: {} }] },
}
const connection = { installationId: 'phone', accountId: 'account' }
const first: ExchangeRecord = { joined: true, observed: [] }

let publication = 0
const envelope = (installationId: string, history: PortableHistory) =>
  writeSyncEnvelope({ version: 1, installationId, publicationId: `publication-${++publication}`, payload: { version: 2, ...history } })

function written(result: SyncWriteResult) {
  if (result.kind !== 'ok') throw new Error(result.kind)
  return result.value
}

function found(result: Discovery) {
  if (result.kind !== 'ok') throw new Error(`Unexpected ${JSON.stringify(result)}`)
  return result.copies
}

function drive() {
  const connect = memorySyncCollection()
  const phone = connect('phone')
  return {
    connect, phone,
    publish: async (owner: string, history: PortableHistory) => written(await connect(owner).create('history', envelope(owner, history))),
    discover: (exchange = first) => discoverCopies(phone, readSyncEnvelope, connection, exchange),
  }
}

/** Three copies this phone has already exchanged with, one from a retired installation. */
async function established() {
  const collection = drive()
  const own = await collection.publish('phone', full)
  const peer = await collection.publish('laptop', full)
  const retired = await collection.publish('old-tablet', { ...empty, events: base })
  const exchange: ExchangeRecord = { joined: true, activeCopyId: own.id, observed: found(await collection.discover()).map(copy => copy.observed) }
  collection.phone.enumerate.mockClear()
  collection.phone.read.mockClear()
  return { ...collection, own, peer, retired, exchange }
}

describe('first connection (example 3)', () => {
  it.each([0, 1, 2])('finds %i empty copies and plans an empty union', async count => {
    const { publish, discover } = drive()
    for (const owner of ['laptop', 'tablet'].slice(0, count)) await publish(owner, empty)
    const copies = found(await discover())
    expect(copies.map(copy => copy.history.events)).toEqual(Array(count).fill([]))
    expect(planMerge([empty, ...copies.map(copy => copy.history)], scheduler, { now: () => at(9), generate: () => 'x' })).toEqual({ kind: 'ready', history: empty })
  })

  it('treats an unconfirmed first creation as absent, not lost', async () => {
    expect(await drive().discover({ joined: true, observed: [], pending: { publicationId: 'p' } })).toEqual({ kind: 'ok', copies: [] })
  })
})

describe('complete discovery', () => {
  it('reads every same-name copy in full, including retired and unchanged ones', async () => {
    const { phone, discover, exchange, own, peer, retired } = await established()
    const copies = found(await discover(exchange))
    expect(copies.map(copy => copy.observed.id)).toEqual([own.id, peer.id, retired.id])
    expect(copies.map(copy => copy.history.events.length)).toEqual([4, 4, 3])
    expect(phone.read.mock.calls.flat().sort()).toEqual([own.id, peer.id, retired.id].sort())
    expect(copies[0]!.observed).toEqual({
      id: own.id, owner: 'phone', revision: own.revision,
      holds: {
        eventIds: ['deck', 'n-a', 'n-b', 'b'], settingsRecordIds: ['record'], settingKeys: ['custom'],
        savedLexemes: [{ id: word('').lexeme.id, version: '2026-10-01' }],
      },
    })
  })

  it('returns the same result whatever order copies are listed in', async () => {
    const { phone, discover, exchange } = await established()
    const expected = await discover(exchange)
    const listing = await phone.enumerate()
    if (listing.kind !== 'ok') throw new Error(listing.kind)
    phone.enumerate.mockResolvedValue({ kind: 'ok', value: [...listing.value].reverse() })
    expect(await discover(exchange)).toEqual(expected)
  })

  it('accepts records gained since the last exchange', async () => {
    const { connect, peer, discover, exchange } = await established()
    const more = { ...full, events: [...full.events, review('c', 'n', 6)], savedLexemes: [word('2026-12-01')] }
    await connect('laptop').replace(peer.id, envelope('laptop', more))
    expect(found(await discover(exchange))[1]!.history).toMatchObject({ events: more.events, savedLexemes: more.savedLexemes })
  })
})

describe('changes while reading', () => {
  it('includes a copy published and one replaced after the first listing', async () => {
    const { phone, connect, publish, peer, discover, exchange } = await established()
    const more = { ...full, events: [...full.events, review('c', 'n', 6)] }
    const read = phone.read.getMockImplementation()!
    phone.read.mockImplementationOnce(async id => {
      const result = await read(id)
      await connect('laptop').replace(peer.id, envelope('laptop', more))
      await publish('new', { ...empty, events: base })
      return result
    })
    // The peer was read before its replacement.
    phone.read.mockResolvedValueOnce(await read(peer.id))
    const copies = found(await discover(exchange))
    expect(copies.map(copy => copy.observed.owner)).toEqual(['phone', 'laptop', 'old-tablet', 'new'])
    expect(copies[1]!.history.events).toEqual(more.events)
    expect(phone.enumerate).toHaveBeenCalledTimes(3)
  })

  it('rereads a stale response and gives up if it stays stale', async () => {
    const { phone, connect, peer, discover, exchange } = await established()
    const stale = await phone.read(peer.id)
    const more = { ...full, events: [...full.events, review('c', 'n', 6)] }
    await connect('laptop').replace(peer.id, envelope('laptop', more))
    const read = phone.read.getMockImplementation()!
    let staleReads = 1
    phone.read.mockImplementation(async id => id === peer.id && staleReads-- > 0 ? stale : read(id))
    expect(found(await discover(exchange))[1]!.history.events).toEqual(more.events)
    staleReads = Infinity
    phone.enumerate.mockClear()
    expect(await discover(exchange)).toEqual({ kind: 'incomplete' })
    expect(phone.enumerate).toHaveBeenCalledTimes(3)
  })

  it('stops if a listing repeats a copy or drops a new one it already showed', async () => {
    const { phone, publish, discover, exchange } = await established()
    const listing = await phone.enumerate()
    if (listing.kind !== 'ok') throw new Error(listing.kind)
    phone.enumerate.mockResolvedValueOnce({ kind: 'ok', value: [...listing.value, listing.value[0]!] })
    expect(await discover(exchange)).toEqual({ kind: 'incomplete' })
    await publish('new', empty)
    const enumerate = phone.enumerate.getMockImplementation()!
    phone.enumerate.mockResolvedValueOnce(await enumerate()).mockResolvedValueOnce(listing)
    expect(await discover(exchange)).toEqual({ kind: 'incomplete' })
  })

  it.each(['unavailable', 'incomplete'] as const)('reports %s listings and reads', async kind => {
    const { phone, discover, exchange } = await established()
    phone.enumerate.mockResolvedValueOnce({ kind })
    expect(await discover(exchange)).toEqual({ kind })
    expect(phone.read).not.toHaveBeenCalled()
    phone.read.mockResolvedValue({ kind })
    expect(await discover(exchange)).toEqual({ kind })
  })

  it('recovers from one incomplete read', async () => {
    const { phone, discover, exchange } = await established()
    phone.read.mockResolvedValueOnce({ kind: 'incomplete' })
    expect(found(await discover(exchange))).toHaveLength(3)
  })
})

describe('lost history (examples 4 and 28)', () => {
  it('stops without reading if established copies disappear', async () => {
    const { phone, connect, discover, exchange, own, peer, retired } = await established()
    const listing = await phone.enumerate()
    if (listing.kind !== 'ok') throw new Error(listing.kind)
    for (const lost of [own, peer, retired]) {
      phone.enumerate.mockResolvedValueOnce({ kind: 'ok', value: listing.value.filter(copy => copy.id !== lost.id) })
      expect(await discover(exchange)).toEqual({ kind: 'problem', problem: { kind: 'missing', copyIds: [lost.id] } })
    }
    expect(phone.read).not.toHaveBeenCalled()
    const elsewhere = memorySyncCollection()('phone')
    expect(await discoverCopies(elsewhere, readSyncEnvelope, connection, exchange))
      .toEqual({ kind: 'problem', problem: { kind: 'missing', copyIds: expect.arrayContaining([own.id, peer.id, retired.id]) } })
    expect(await discoverCopies(connect('phone'), readSyncEnvelope, connection, { joined: true, observed: [], activeCopyId: 'gone' }))
      .toEqual({ kind: 'problem', problem: { kind: 'missing', copyIds: ['gone'] } })
  })

  it.each<[string, Partial<PortableHistory>]>([
    // The same number of events, so a count would not show the loss.
    ['an event', { events: [...base, review('c', 'n', 6)] }],
    ['a settings record', { settingsHistory: { version: 1, records: [] } }],
    ['a setting', { settings: {} }],
    ['a saved lexeme', { savedLexemes: [] }],
    ['a newer saved lexeme', { savedLexemes: [word('2026-09-01')] }],
  ])('stops if a copy loses %s', async (_, loss) => {
    const { connect, peer, discover, exchange } = await established()
    await connect('laptop').replace(peer.id, envelope('laptop', { ...full, ...loss }))
    expect(await discover(exchange)).toEqual({ kind: 'problem', problem: { kind: 'regressed', copyIds: [peer.id] } })
  })

  it('detects a loss even if the revision is unchanged', async () => {
    const { phone, peer, discover, exchange } = await established()
    const read = phone.read.getMockImplementation()!
    phone.read.mockImplementation(async id => id === peer.id
      ? { kind: 'ok', value: { ...peer, contents: envelope('laptop', { ...full, events: base }) } } : read(id))
    expect(await discover(exchange)).toEqual({ kind: 'problem', problem: { kind: 'regressed', copyIds: [peer.id] } })
  })

  it('identifies a copy it cannot read or does not support', async () => {
    const { connect, peer, discover, exchange } = await established()
    for (const contents of ['', '{"version":1', envelope('laptop', full).replace(/"version":1}$/, '"version":9}')]) {
      await connect('laptop').replace(peer.id, contents)
      expect(await discover(exchange)).toEqual({ kind: 'problem', problem: { kind: 'unreadable', copyId: peer.id, error: expect.any(Error) } })
    }
  })
})

describe('ownership', () => {
  it('stops if the contents name another installation', async () => {
    const { connect, peer, discover, exchange } = await established()
    await connect('laptop').replace(peer.id, envelope('phone', full))
    expect(await discover(exchange)).toEqual({ kind: 'problem', problem: { kind: 'owner', copyIds: [peer.id] } })
  })

  it('stops if a known copy changes owner, even when its contents agree', async () => {
    const { publish, discover, exchange, peer } = await established()
    const observed = exchange.observed.map(copy => copy.id === peer.id ? { ...copy, owner: 'desktop' } : copy)
    expect(await discover({ ...exchange, observed })).toEqual({ kind: 'problem', problem: { kind: 'owner', copyIds: [peer.id] } })
    const other = await publish('desktop', empty)
    expect(await discover({ joined: true, observed: [], activeCopyId: other.id })).toEqual({ kind: 'problem', problem: { kind: 'owner', copyIds: [other.id] } })
  })
})
