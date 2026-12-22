import 'fake-indexeddb/auto'
import { describe, expect, it, vi } from 'vitest'
import { eventChange, mergeEvents, reduceEvents, type Event } from '../src/core/events'
import { expectationOf, planRestore, type RestoreSource } from '../src/core/restore'
import { readJsonBackup, writeJsonBackup } from '../src/infra/importExport/json'
import { createFsrsScheduler } from '../src/infra/scheduler/fsrs'
import { createIndexedDbStorage } from '../src/infra/storage/indexeddb'
import { createMemoryStorage } from '../src/infra/storage/memory'
import { prepareBackup } from '../src/modules/backup'
import { makeDeckEvent, makeNote, makeNoteEvents, makeReview } from './fixtures'

const scheduler = createFsrsScheduler()
const time = '2026-01-02T12:00:00.000Z'
const later = '2026-01-03T12:00:00.000Z'
const log: Event[] = [
  makeDeckEvent(), ...makeNoteEvents(),
  { id: 'link', schemaVersion: 1, type: 'noteLinkDeclined', noteId: 'n', timestamp: time },
  { id: 'review', schemaVersion: 1, type: 'cardReviewed', review: makeReview({ timestamp: time }), timestamp: time },
]
const legacy = { version: 1, events: log, settings: { theme: 'dark' } }
const edit = {
  id: 'edit', type: 'noteEdited', schemaVersion: 2, timestamp: later,
  reportedAt: time, parentIds: ['1'], note: makeNote({ meaning: 'hi' }),
} satisfies Event
const settingsHistory = { version: 1, records: [
  { id: 'choice', kind: 'entry', timestamp: time, data: { theme: 'dark' } },
  { id: 'decision', kind: 'decision', timestamp: later, data: { chosen: 'choice' } },
] } as const

function confirm(device: RestoreSource, backup: RestoreSource) {
  const result = planRestore(device, backup, scheduler)
  if (!result.ok) throw new Error('Unexpected restore problem')
  return expectationOf(result.plan)
}

describe('mixed event histories', () => {
  it('keeps legacy data intact across a new edit, export and repeated restore', async () => {
    const source = readJsonBackup(JSON.stringify(legacy))
    const storage = createMemoryStorage(scheduler)
    await storage.restoreBackup(source, confirm({ events: [], settings: {} }, source))
    expect(await storage.readLibrary()).toMatchObject({
      notes: [makeNote()], decks: [makeDeckEvent().deck],
      cards: reduceEvents(log, scheduler).cards, links: new Map([['n', log[3]]]),
    })
    expect(await storage.readSettings()).toEqual(legacy.settings)
    await storage.appendNoteEdit(makeNote(), edit.note, 'edit', time)
    const mixed = await storage.readEvents()
    expect(mixed.slice(0, log.length)).toEqual(log)
    expect(mixed[log.length]).toEqual({ ...edit, timestamp: '2026-01-02T12:00:00.001Z' })
    const restored = readJsonBackup(writeJsonBackup(mixed, source.settings))
    expect(mergeEvents(restored.events, source.events)).toEqual(mergeEvents(mixed, []))
    expect(confirm(restored, source).eventIds).toEqual([])
    expect(reduceEvents(restored.events, scheduler).notes).toEqual([edit.note])
  })

  it('distinguishes a known root, unknown legacy ancestry and a reported review time', () => {
    const root = { ...makeDeckEvent(), schemaVersion: 2, parentIds: [], reportedAt: makeDeckEvent().timestamp } as const
    expect(eventChange(root)).toMatchObject({ parentIds: [], reportedAt: root.timestamp })
    expect(eventChange(log[1]!)).toMatchObject({ parentIds: null, reportedAt: undefined })
    expect(eventChange(log[4]!).reportedAt).toBe(time)
    const review = { ...log[4]!, schemaVersion: 2, parentIds: [], timestamp: later } as Event
    const copy = readJsonBackup(writeJsonBackup([...log.slice(0, 4), review], {}))
    expect(reduceEvents(copy.events, scheduler)).toEqual(reduceEvents(log, scheduler))
    expect(() => reduceEvents([...log.slice(0, 4), { ...log[4]!, timestamp: later }], scheduler)).toThrow()
  })

  it.each([
    { parentIds: [] }, { parentIds: ['2'] }, { parentIds: ['missing'] },
    { parentIds: ['edit'] }, { parentIds: ['1', '1'] }, { timestamp: log[1]!.timestamp, reportedAt: log[1]!.timestamp },
    { reportedAt: '2027-01-01T00:00:00.000Z' },
  ])('refuses invalid parents or times without appending %#', async patch => {
    const storage = createMemoryStorage(scheduler)
    await storage.appendEvents(log)
    await expect(storage.appendEvent({ ...edit, ...patch })).rejects.toThrow()
    expect(await storage.readEvents()).toEqual(log)
  })

  it('uses the visible note as parent even after a restore appends older changes', async () => {
    const storage = createMemoryStorage(scheduler)
    await storage.appendEvents([...log, edit])
    const older = { ...edit, id: 'older', timestamp: time, note: makeNote({ meaning: 'older' }) }
    await storage.appendEvent(older)
    await storage.appendNoteDeletion(edit.note, 'delete', time)
    expect((await storage.readEvents())[log.length + 2]).toMatchObject({ parentIds: ['edit'], reportedAt: time })
  })

  it('requires a version 2 undo to follow its review and preserves the original review', () => {
    const undo = {
      id: 'undo', type: 'reviewUndone', schemaVersion: 2, timestamp: later,
      reportedAt: time, parentIds: [], reviewEventId: 'review',
    } satisfies Event
    expect(reduceEvents([...log, undo], scheduler).reviews).toEqual([])
    expect(() => reduceEvents([...log, { ...undo, timestamp: time }], scheduler)).toThrow('Undo must follow')
    expect(reduceEvents(log, scheduler).reviews).toHaveLength(1)
  })

  it('rejects cycles and keeps independent changes even when one has a later time', () => {
    const other = { ...edit, id: 'other', timestamp: '2026-01-04T00:00:00.000Z' }
    expect(mergeEvents([...log, edit], [other]).slice(-2)).toEqual([edit, other])
    expect(() => mergeEvents(log, [{ ...edit, parentIds: ['other'] }, { ...other, parentIds: ['edit'] }])).toThrow()
  })

  it('rejects unsupported, ambiguous and malformed envelopes', () => {
    const mixed = { ...legacy, version: 2, settingsHistory, events: [...log, edit] }
    for (const invalid of [
      { ...legacy, events: mixed.events }, { ...legacy, settingsHistory },
      { ...mixed, version: 3 }, { ...mixed, settingsHistory: { ...settingsHistory, version: 2 } },
      { ...mixed, events: [{ ...edit, schemaVersion: 3 }] }, { ...mixed, events: [{ ...edit, reportedAt: undefined }] },
      { ...mixed, events: [{ ...edit, parentIds: [null] }] }, { ...mixed, events: [{ ...log[4], parentIds: [] }] },
      { ...mixed, events: [{ ...log[4], schemaVersion: 2, parentIds: [], reportedAt: time }] },
    ]) expect(() => readJsonBackup(JSON.stringify(invalid))).toThrow()
  })
})

function openOld(name: string) {
  return new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(name, 2)
    request.onupgradeneeded = () => {
      const db = request.result
      const events = db.createObjectStore('events', { autoIncrement: true })
      log.forEach(event => events.add(event))
      db.createObjectStore('settings').put(legacy.settings, 'current')
      db.createObjectStore('savedLexemes')
      db.createObjectStore('lexiconChecks')
    }
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
}

describe('IndexedDB upgrade', () => {
  it('closes a cached connection, excludes older writers and preserves the original rows', async () => {
    const name = 'mixed-upgrade'
    const old = await openOld(name)
    old.onversionchange = () => old.close()
    const storage = await createIndexedDbStorage(scheduler, name)
    try {
      expect(() => old.transaction('events', 'readwrite')).toThrow()
      await expect(openOld(name)).rejects.toMatchObject({ name: 'VersionError' })
      expect(await storage.readEvents()).toEqual(log)
      expect(await storage.readSettings()).toEqual(legacy.settings)
      await storage.appendNoteEdit(makeNote(), edit.note, 'edit', later)
    } finally { storage.close() }
    const reopened = await createIndexedDbStorage(scheduler, name)
    try { expect(await reopened.readEvents()).toEqual([...log, { ...edit, reportedAt: later }]) } finally { reopened.close() }
  })

  it('aborts a blocked upgrade and allows the original database to reopen before retry', async () => {
    const name = 'mixed-blocked'
    const old = await openOld(name)
    await expect(createIndexedDbStorage(scheduler, name)).rejects.toMatchObject({ name: 'UpgradeBlockedError' })
    old.close()
    const unchanged = await openOld(name)
    expect(unchanged.version).toBe(2)
    unchanged.close()
    const retry = await createIndexedDbStorage(scheduler, name)
    try {
      expect(await retry.readEvents()).toEqual(log)
      expect(await retry.readSettings()).toEqual(legacy.settings)
    } finally { retry.close() }
  })

  it('rolls back a failed restore and round-trips separate history and decisions across reopen', async () => {
    const name = 'mixed-history'
    const storage = await createIndexedDbStorage(scheduler, name)
    const source = readJsonBackup(writeJsonBackup([...log, edit], legacy.settings, settingsHistory))
    const expected = confirm({ events: [], settings: {} }, source)
    try {
      await expect(storage.restoreBackup({ ...source, version: 3 }, expected)).rejects.toThrow()
      await expect(storage.restoreBackup({ ...source, events: [...log, { ...edit, parentIds: ['missing'] }] }, expected)).rejects.toThrow()
      expect(await storage.readEvents()).toEqual([])
      const spy = vi.spyOn(IDBObjectStore.prototype, 'put').mockImplementationOnce(() => { throw new Error('write failed') })
      try { await expect(storage.restoreBackup(source, expected)).rejects.toThrow('write failed') } finally { spy.mockRestore() }
      expect(await storage.readEvents()).toEqual([])
      expect(await storage.readSettings()).toEqual({})
      expect((await storage.readSettingsHistory()).records).toEqual([])
      await storage.restoreBackup(source, expected)
    } finally { storage.close() }
    const reopened = await createIndexedDbStorage(scheduler, name)
    try {
      const result = await prepareBackup({ storage: reopened, scheduler, clock: { now: () => later } }, { read: readJsonBackup, write: writeJsonBackup })
      expect(readJsonBackup(new TextDecoder().decode(result!.file.bytes))).toEqual(source)
      expect(confirm(source, source).historyIds).toEqual([])
      const conflict = { ...source, settingsHistory: { version: 1 as const, records: [{ ...settingsHistory.records[0], data: null }] } }
      expect(planRestore(source, conflict, scheduler)).toEqual({ ok: false, problem: { kind: 'historyConflict' } })
    } finally { reopened.close() }
  })
})
