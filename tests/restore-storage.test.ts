import 'fake-indexeddb/auto'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { expectationOf, planRestore, StaleRestoreError } from '../src/core/restore'
import type { RestoreSource } from '../src/core/restore'
import type { Storage } from '../src/core/storage'
import { createIndexedDbStorage } from '../src/infra/storage/indexeddb'
import { createMemoryStorage } from '../src/infra/storage/memory'
import { readJsonBackup, writeJsonBackup } from '../src/infra/importExport/json'
import { makeLexeme } from './fixtures'
import { describeProblem } from '../src/modules/restore'
import { at, backupEvents, deck, noteWithCard, review, scheduler } from './restore-fixtures'

let close: (() => void) | undefined
let database = 0
afterEach(() => {
  close?.()
  close = undefined
  vi.restoreAllMocks()
})

const adapters: [string, () => Promise<Storage>][] = [
  ['memory', async () => createMemoryStorage(scheduler)],
  ['IndexedDB', async () => {
    const storage = await createIndexedDbStorage(scheduler, `restore-${++database}`)
    close = () => storage.close()
    return storage
  }],
]

async function expectation(storage: Storage, backup: RestoreSource) {
  const check = planRestore({ events: await storage.readEvents(), settings: await storage.readSettings(), settingsHistory: await storage.readSettingsHistory(), savedLexemes: await storage.lexiconStore?.savedLexemes() }, backup, scheduler)
  if (!check.ok) throw new Error('Unexpected problem')
  return expectationOf(check.plan)
}

describe.each(adapters)('%s restoreBackup', (_name, create) => {
  it.each(['backup', 'combined'])('rejects a reused card ID in the %s history before writing', async kind => {
    const storage = await create()
    const original = backupEvents(1)
    original.push({ type: 'noteDeleted', schemaVersion: 1, id: 'delete', timestamp: at(4), noteId: 'b0' })
    const local = kind === 'backup' ? [] : original
    if (local.length) await storage.appendEvents(local)
    const settings = { 'cardVisibility:b0-card': 'suspended' }
    await storage.writeSettings(settings)
    const events = [...(local.length ? [original[0]!] : original), ...noteWithCard('new', 5)]
    const savedLexemes = [{ lexeme: makeLexeme(), version: '2026-01-01', inLexicon: false }]
    const backup = { events, settings: { goal: 10 }, savedLexemes }
    const expected = await expectation(storage, backup)
    const addition = events[events.length - 1]!
    if (addition.type !== 'cardAdded') throw new Error('Expected card addition')
    addition.card.id = 'b0-card'
    const check = planRestore({ events: local, settings }, backup, scheduler)
    if (check.ok) throw new Error('Expected a collision')
    expect(check.problem).toMatchObject({ kind, backup: { event: { id: 'new-b' } } })
    const source = kind === 'backup' ? 'backup' : 'combined history'
    expect(describeProblem(check.problem).report).toContain(`card ID already used in the ${source}`)
    await expect(storage.restoreBackup(backup, expected)).rejects.toThrow(StaleRestoreError)
    expect(await storage.readEvents()).toEqual(local)
    expect(await storage.readSettings()).toEqual(settings)
    expect(await storage.lexiconStore?.savedLexemes()).toEqual([])

    addition.card.id = 'new-card'
    await storage.restoreBackup(backup, expected)
    expect(await storage.lexiconStore?.savedLexemes()).toEqual(savedLexemes)
    const repeat = await expectation(storage, backup)
    expect(repeat.eventIds).toEqual([])
    await storage.restoreBackup(backup, repeat)
    expect(await storage.readEvents()).toEqual([...original, ...noteWithCard('new', 5)])
    expect(await storage.readCards()).toMatchObject([{ id: 'new-card', schedulingState: scheduler.initialState(at(5)) }])
    expect(await storage.readSettings()).toEqual({ ...settings, goal: 10 })
  })

  it('keeps a deleted note deleted, and refuses an edit that competes with its deletion', async () => {
    const storage = await create()
    const shared = backupEvents(1)
    await storage.appendEvents(shared)
    const change = { schemaVersion: 2 as const, timestamp: at(9), reportedAt: at(9), parentIds: ['b0-a'] }
    const note = (await storage.readNotes())[0]!
    const edited = readJsonBackup(writeJsonBackup([...shared, { ...change, id: 'edit', type: 'noteEdited', note: { ...note, meaning: 'changed' } }], {}, { version: 1, records: [] }))
    const expected = await expectation(storage, edited)
    await storage.appendNoteDeletion(note, 'gone', at(7))
    const before = await storage.readEvents()
    await expect(storage.restoreBackup(edited, { ...expected, deviceEvents: before.length })).rejects.toThrow(StaleRestoreError)
    expect(await storage.readEvents()).toEqual(before)

    const reviewed = readJsonBackup(writeJsonBackup([...shared, review('late', 'b0', 9)], {}))
    await storage.restoreBackup(reviewed, await expectation(storage, reviewed))
    expect((await storage.readEvents()).map(event => event.id)).toEqual([...before.map(event => event.id), 'late'])
    const library = await storage.readLibrary()
    expect([library.notes, library.cards, library.reviews.length]).toEqual([[], [], 2])
    expect((await expectation(storage, reviewed)).eventIds).toEqual([])
  })

  it('restores active and undone reviews from a JSON backup', async () => {
    const storage = await create()
    const events = backupEvents(2)
    events.push({ id: 'undo', type: 'reviewUndone', timestamp: at(4), schemaVersion: 1, reviewEventId: 'b0-rev' })
    const backup = readJsonBackup(writeJsonBackup(events, {}))
    await storage.restoreBackup(backup, await expectation(storage, backup))
    expect(await storage.readEvents()).toEqual(events)
    const initial = scheduler.initialState(at(2))
    expect((await storage.readCards()).map(card => card.schedulingState))
      .toEqual([initial, scheduler.review(initial, 'good', at(3))])
  })

  it('adds missing events after the stored ones and only missing settings', async () => {
    const storage = await create()
    const local = [deck('d-deck', 0), ...noteWithCard('d0', 10)]
    await storage.appendEvents(local)
    await storage.writeSettings({ theme: 'dark' })
    const events = backupEvents(3)
    const backup = { events, settings: { theme: 'light', goal: 20 } }
    await storage.restoreBackup(backup, await expectation(storage, backup))
    expect(await storage.readEvents()).toEqual([...local, ...events])
    expect(await storage.readSettings()).toEqual({ theme: 'dark', goal: 20 })
    expect(await storage.readNotes()).toHaveLength(4)
    expect(await storage.readCards()).toHaveLength(4)
  })

  it('writes nothing when another write happened since the plan', async () => {
    const storage = await create()
    const backup = { events: backupEvents(2), settings: { goal: 1 } }
    const expected = await expectation(storage, backup)
    await storage.appendEvent(deck('other', 0))
    await expect(storage.restoreBackup(backup, expected)).rejects.toBeInstanceOf(StaleRestoreError)
    expect(await storage.readEvents()).toEqual([deck('other', 0)])
    expect(await storage.readSettings()).toEqual({})
  })

  it('writes nothing when the combination became invalid', async () => {
    const storage = await create()
    const backup = { events: [deck('b-deck', 1, 'de')], settings: {} }
    const expected = await expectation(storage, backup)
    await storage.appendEvent(deck('d-deck', 0, 'fr'))
    await expect(storage.restoreBackup(backup, expected)).rejects.toBeInstanceOf(StaleRestoreError)
    expect(await storage.readEvents()).toHaveLength(1)
  })

  it('isolates stored data from the caller and finds nothing new the second time', async () => {
    const storage = await create()
    const events = backupEvents(1)
    const backup = { events, settings: { goal: 1 } }
    await storage.restoreBackup(backup, await expectation(storage, backup))
    if (events[1]!.type === 'noteAdded') events[1]!.note.tags.push('changed')
    expect((await storage.readNotes())[0]!.tags).toEqual([])
    expect(await expectation(storage, { events: backupEvents(1), settings: { goal: 1 } })).toEqual({ eventIds: [], historyIds: [], lexemeIds: [], settingKeys: [], deviceEvents: 4 })
  })
})

describe('IndexedDB restoreBackup atomicity', () => {
  it('rolls back events and settings when a later write fails', async () => {
    const storage = await createIndexedDbStorage(scheduler, `restore-${++database}`)
    close = () => storage.close()
    const backup = { events: backupEvents(2), settings: { goal: 1 } }
    const expected = await expectation(storage, backup)
    const original = IDBObjectStore.prototype.add
    let calls = 0
    vi.spyOn(IDBObjectStore.prototype, 'add').mockImplementation(function (this: IDBObjectStore, ...args) {
      if (++calls === 3) throw new Error('write failed')
      return original.apply(this, args)
    })
    await expect(storage.restoreBackup(backup, expected)).rejects.toThrow('write failed')
    vi.restoreAllMocks()
    expect(await storage.readEvents()).toEqual([])
    expect(await storage.readSettings()).toEqual({})
  })
})
