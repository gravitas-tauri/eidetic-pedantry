import 'fake-indexeddb/auto'
import { describe, expect, it, vi } from 'vitest'
import type { Event } from '../src/core/events'
import type { ExchangeRecord } from '../src/core/ports/SyncRecords'
import { expectationOf, planRestore } from '../src/core/restore'
import { readJsonBackup, writeJsonBackup } from '../src/infra/importExport/json'
import { createFsrsScheduler } from '../src/infra/scheduler/fsrs'
import { createIndexedDbStorage, purgeIndexedDbStorage } from '../src/infra/storage/indexeddb'
import { prepareBackup } from '../src/modules/backup'
import { makeDeckEvent, makeNoteEvents } from './fixtures'
import { repairStore } from './repair-store'

const scheduler = createFsrsScheduler()
const events: Event[] = [makeDeckEvent(), ...makeNoteEvents()]
const settings = { theme: 'dark' }
const history = { version: 1, records: [
  { id: 'choice', kind: 'entry', timestamp: '2026-01-02T12:00:00.000Z', data: { theme: 'dark' } },
] } as const
const word = {
  lexeme: { id: 'word', lemma: 'mot', partOfSpeech: 'noun', gender: 'masculine', glosses: { en: ['word'] } },
  version: '2026-12-23', inLexicon: true,
}
const check = { version: '2026-12-23', cleanedText: { kind: 'word', lemma: 'mot' }, candidateIds: ['word'] }
const holds = { eventIds: ['secret-event'], settingsRecordIds: [], settingKeys: [], savedLexemes: [{ id: 'secret-word', version: '2026-12-23' }] }
const exchange: ExchangeRecord = {
  activeCopyId: 'secret-copy',
  observed: [
    { id: 'secret-copy', owner: 'secret-owner-1', revision: 'secret-revision-1', holds },
    { id: 'secret-peer', owner: 'secret-owner-2', revision: 'secret-revision-2', holds },
  ],
  pending: { publicationId: 'secret-publication', targetId: 'secret-copy' },
  lastConfirmedAt: '2026-01-05T09:08:07.654Z',
}
const open = (name: string) => createIndexedDbStorage(scheduler, name)

/** Populate the stores each released version had. */
function openOld(name: string, version: number) {
  return new Promise<void>((resolve, reject) => {
    const request = indexedDB.open(name, version)
    request.onupgradeneeded = () => {
      const db = request.result
      const log = db.createObjectStore('events', { autoIncrement: true })
      for (const event of events) log.add(event)
      const values = db.createObjectStore('settings')
      values.put(settings, 'current')
      if (version >= 3) values.put(history, 'history')
      if (version >= 2) {
        db.createObjectStore('savedLexemes').put(word, 'word')
        db.createObjectStore('lexiconChecks').put(check, 'n')
      }
      if (version >= 5) db.createObjectStore('sync')
    }
    request.onsuccess = () => { request.result.close(); resolve() }
    request.onerror = () => reject(request.error)
  })
}

describe('sync records', () => {
  it.each([1, 2, 3, 4, 5])('upgrades a populated version %i store without connecting or changing it', async version => {
    const name = `sync-upgrade-${version}`
    await openOld(name, version)
    const storage = await open(name)
    try {
      expect(await storage.syncRecords.read()).toBeUndefined()
      expect(await storage.readEvents()).toEqual(events)
      expect(await storage.readSettingsSnapshot!()).toEqual({
        settings, settingsHistory: version >= 3 ? history : { version: 1, records: [] },
      })
      expect(await storage.lexiconStore.savedLexemes()).toEqual(version >= 2 ? [word] : [])
      expect(await storage.lexiconStore.checks()).toEqual(new Map(version >= 2 ? [['n', check]] : []))
      const connection = await storage.syncRecords.connect('account')
      expect(await storage.syncRecords.read()).toEqual({ connection, exchange: { observed: [] } })
      expect(await storage.syncRecords.capture()).not.toHaveProperty('repaired')
      await repairStore(name, [])
    } finally { storage.close() }
    const reopened = await open(name)
    try {
      expect(await reopened.syncRecords.capture()).toMatchObject({ repaired: true })
    } finally { reopened.close() }
  })

  it('shares one identity, account and exchange between windows and across reopening', async () => {
    const name = 'sync-windows'
    const [first, second] = [await open(name), await open(name)]
    let connection
    try {
      const results = await Promise.all([first.syncRecords.connect('account'), second.syncRecords.connect('other')])
      connection = results[0]
      expect(connection).toEqual({ installationId: expect.stringMatching(/\S/), accountId: 'account' })
      expect(results[1]).toEqual(connection)
      const observe = (id: string) => (current: ExchangeRecord) =>
        ({ ...current, observed: [...current.observed, { id, owner: id, revision: '1', holds }] })
      expect(await Promise.all([
        first.syncRecords.updateExchange(connection, observe('a')),
        second.syncRecords.updateExchange(connection, observe('b')),
      ])).toEqual([true, true])
      expect((await first.syncRecords.read())!.exchange.observed.map(copy => copy.id)).toEqual(['a', 'b'])
      await second.syncRecords.updateExchange(connection, () => exchange)
    } finally {
      first.close()
      second.close()
    }
    const windows = [await open(name), await open(name)]
    try {
      for (const { syncRecords } of windows) expect(await syncRecords.read()).toEqual({ connection, exchange })
    } finally { for (const window of windows) window.close() }
  })

  it('refuses another account or installation and rolls back a failed update', async () => {
    const storage = await open('sync-refusal')
    const { syncRecords } = storage
    try {
      await expect(syncRecords.connect(' ')).rejects.toThrow()
      expect(await syncRecords.read()).toBeUndefined()
      const early = vi.fn(() => exchange)
      expect(await syncRecords.updateExchange({ installationId: 'x', accountId: 'account' }, early)).toBe(false)
      const connection = await syncRecords.connect('account')
      await syncRecords.updateExchange(connection, () => exchange)
      expect(await syncRecords.updateExchange({ ...connection, accountId: 'other' }, early)).toBe(false)
      expect(await syncRecords.updateExchange({ ...connection, installationId: 'other' }, early)).toBe(false)
      expect(early).not.toHaveBeenCalled()
      await expect(syncRecords.updateExchange(connection, () => { throw new Error('stop') })).rejects.toThrow('stop')
      expect(await syncRecords.read()).toEqual({ connection, exchange })
    } finally { storage.close() }
  })

  it('keeps connection records out of backups and unchanged by a restore', async () => {
    const storage = await open('sync-backup')
    const target = await open('sync-backup-target')
    const services = { storage, scheduler, clock: { now: () => '2026-01-06T12:00:00.000Z' } }
    const codec = { read: readJsonBackup, write: writeJsonBackup }
    try {
      const connection = await storage.syncRecords.connect('secret-account')
      await storage.syncRecords.updateExchange(connection, () => exchange)
      expect(await prepareBackup(services, codec)).toBeNull()

      await storage.appendEvents(events)
      await storage.writeSettings(settings)
      const text = new TextDecoder().decode((await prepareBackup(services, codec))!.file.bytes)
      expect(text).not.toContain('secret')
      expect(text).not.toContain(connection.installationId)
      expect(text).not.toContain(exchange.lastConfirmedAt)

      const own = await target.syncRecords.connect('account')
      const backup = readJsonBackup(text)
      const result = planRestore({ events: [], settings: {} }, backup, scheduler)
      if (!result.ok) throw new Error('Unexpected restore problem')
      await target.restoreBackup(backup, expectationOf(result.plan))
      expect(await target.readEvents()).toEqual(events)
      expect(await target.syncRecords.read()).toEqual({ connection: own, exchange: { observed: [] } })
    } finally {
      storage.close()
      target.close()
    }
  })

  it('gives a new store a fresh identity after removal', async () => {
    const name = 'sync-fresh'
    const storage = await open(name)
    const old = await storage.syncRecords.connect('account')
    await storage.syncRecords.updateExchange(old, () => exchange)
    storage.close()
    await purgeIndexedDbStorage(() => {}, name)
    const fresh = await open(name)
    try {
      expect(await fresh.syncRecords.read()).toBeUndefined()
      const connection = await fresh.syncRecords.connect('account')
      expect(connection.installationId).not.toBe(old.installationId)
      expect(await fresh.syncRecords.updateExchange(old, () => exchange)).toBe(false)
      expect(await fresh.syncRecords.read()).toEqual({ connection, exchange: { observed: [] } })
    } finally { fresh.close() }
  })
})
