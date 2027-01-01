import 'fake-indexeddb/auto'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { Event } from '../src/core/events'
import type { Lexicon } from '../src/core/ports/Lexicon'
import type { ExchangeRecord, LocalCapture } from '../src/core/ports/SyncRecords'
import { defaultPreferences, type Preferences } from '../src/core/preferences'
import type { Settings } from '../src/core/storage'
import { recordSettings } from '../src/core/storage/history'
import { planMerge, type PortableHistory, type MergeChoices } from '../src/core/sync'
import { createIndexedDbStorage, purgeIndexedDbStorage, type IndexedDbStorage } from '../src/infra/storage/indexeddb'
import { refreshLexicon } from '../src/modules/lexicon/refresh'
import { makeLexeme } from './fixtures'
import { repairStore } from './repair-store'
import { at, deck, noteWithCard, review, scheduler } from './restore-fixtures'

const base = [deck('deck', 0), ...noteWithCard('n', 1)]
const word = (lemma: string, version: string, inLexicon = true) => ({ lexeme: makeLexeme({ lemma }), version, inLexicon })
const theme = (value: Preferences['theme']): Settings => ({ preferences: { ...defaultPreferences(), theme: value } })
const pending = (publicationId: string) => (current: ExchangeRecord): ExchangeRecord => ({ ...current, pending: { publicationId } })
const eventIds = (events: readonly Event[]) => events.map(event => event.id)

let database = 0
const opened: IndexedDbStorage[] = []
async function open(name = `sync-commit-${++database}`) {
  const storage = await createIndexedDbStorage(scheduler, name)
  opened.push(storage)
  return storage
}

/** A connected device with one review, a setting and two saved lexemes. */
async function phone(name?: string) {
  const storage = await open(name)
  await storage.initializeSettings()
  await storage.appendEvents([...base, review('b', 'n', 5)])
  await storage.writeSettings({ 'cardVisibility:n-card': 'suspended' })
  await storage.lexiconStore.saveLexeme(word('oasis', '2026-10-01'))
  await storage.lexiconStore.saveLexeme(word('plage', '2026-10-01'))
  await storage.syncRecords.connect('account')
  return storage
}

/** Another device's copy: a different review, a recorded theme, one newer and one unseen lexeme. */
function laptop(events: readonly Event[] = [...base, review('c', 'n', 5)]): PortableHistory {
  let id = 0
  const sources = { now: () => at(6), generate: () => `laptop-${++id}` }
  const settings = theme('dark')
  return {
    events, settings, settingsHistory: recordSettings(recordSettings([], {}, {}, sources).records, {}, settings, sources),
    savedLexemes: [word('oasis', '2026-12-01'), word('table', '2026-11-01')],
  }
}

async function capture(storage: IndexedDbStorage): Promise<LocalCapture> {
  return (await storage.syncRecords.capture())!
}

function merge(histories: readonly PortableHistory[], choices?: MergeChoices) {
  let id = 0
  const plan = planMerge(histories, scheduler, { now: () => at(9), generate: () => `decision-${++id}` }, choices)
  if (plan.kind !== 'ready') throw new Error(`Unexpected ${plan.kind}`)
  return plan.history
}

afterEach(() => {
  vi.restoreAllMocks()
  for (const storage of opened.splice(0)) storage.close()
})

describe('local capture', () => {
  it('holds the connection, exchange and every portable record, but no device-only records', async () => {
    const storage = await phone()
    const { syncRecords, lexiconStore } = storage
    const { connection } = (await syncRecords.read())!
    await syncRecords.updateExchange(connection, pending('p'))
    const captured = await capture(storage)
    expect(captured).toEqual({
      connection, exchange: { observed: [], pending: { publicationId: 'p' } }, marker: expect.any(String),
      history: {
        events: [...base, review('b', 'n', 5)], ...await storage.readSettingsSnapshot!(), savedLexemes: await lexiconStore.savedLexemes(),
      },
    })
    await lexiconStore.recordRefresh('fr', '2026-12-01', { changed: 1, newlyMatched: 0, complete: false })
    await syncRecords.updateExchange(connection, pending('q'))
    expect((await capture(storage)).marker).toBe(captured.marker)
  })

  it('returns nothing before an account is connected', async () => {
    const storage = await open()
    await storage.appendEvents(base)
    expect(await storage.syncRecords.capture()).toBeUndefined()
    const connection = { installationId: 'x', accountId: 'account' }
    expect(await storage.syncRecords.commit({ connection, marker: '' }, laptop(), pending('p'))).toBe('disconnected')
    expect(await storage.readEvents()).toEqual(base)
  })
})

describe('commit', () => {
  it('adds everything the merge gained with the pending work, and keeps it after reopening', async () => {
    const name = `sync-commit-${++database}`
    const storage = await phone(name)
    const changed = vi.fn()
    storage.onLibraryChange(changed)
    const captured = await capture(storage)
    const merged = merge([captured.history, laptop()])
    expect(await storage.syncRecords.commit(captured, merged, pending('p'))).toBe('committed')
    expect(changed).toHaveBeenCalledOnce()
    storage.close()

    const reopened = await open(name)
    const after = await capture(reopened)
    // Stored events keep their positions. Only the missing review is appended.
    expect(eventIds(after.history.events)).toEqual(['deck', 'n-a', 'n-b', 'b', 'c'])
    expect(after.history.settings).toEqual({ 'cardVisibility:n-card': 'suspended', ...theme('dark') })
    expect(new Set(after.history.settingsHistory.records)).toEqual(new Set(merged.settingsHistory.records))
    expect(after.history.savedLexemes).toEqual(expect.arrayContaining([word('oasis', '2026-12-01'), word('plage', '2026-10-01'), word('table', '2026-11-01')]))
    expect(after.history.savedLexemes).toHaveLength(3)
    expect(after.exchange).toEqual({ observed: [], pending: { publicationId: 'p' } })
    expect(merge([after.history])).toEqual(merged)
    expect((await reopened.readLibrary()).reviews.map(item => item.id).sort()).toEqual(['b-r', 'c-r'])
  })

  it('keeps one copy of each record when a retry commits the same history (example 9)', async () => {
    const storage = await phone()
    const first = await capture(storage)
    const merged = merge([first.history, laptop()])
    await storage.syncRecords.commit(first, merged, pending('p'))
    const second = await capture(storage)
    const put = vi.spyOn(IDBObjectStore.prototype, 'put')
    const add = vi.spyOn(IDBObjectStore.prototype, 'add')
    expect(await storage.syncRecords.commit(second, merge([second.history, laptop()]), () => ({ observed: [], lastConfirmedAt: at(9) }))).toBe('committed')
    expect(add).not.toHaveBeenCalled()
    expect(put).toHaveBeenCalledOnce()
    vi.restoreAllMocks()
    const after = await capture(storage)
    expect(after).toEqual({ ...second, exchange: { observed: [], lastConfirmedAt: at(9) } })
  })

  it('stores a setting decision once so a retry does not ask again', async () => {
    const storage = await phone()
    for (const value of ['dark', 'light'] as const) await storage.writeSettings({ 'cardVisibility:n-card': 'suspended', ...theme(value) })
    const captured = await capture(storage)
    const question = planMerge([captured.history, laptop()], scheduler, { now: () => at(9), generate: () => 'unused' })
    if (question.kind !== 'choices') throw new Error('Expected a choice')
    const dark = question.conflicts[0]!.options.find(option => option.value === 'dark')!
    await storage.syncRecords.commit(captured, merge([captured.history, laptop()], { basis: question.basis, optionIds: [dark.id] }), pending('p'))
    const after = await capture(storage)
    expect(after.history.settings).toMatchObject(theme('dark'))
    expect(after.history.settingsHistory.records.filter(record => record.kind === 'decision')).toHaveLength(1)
    expect(merge([after.history, laptop()]).settingsHistory.records).toHaveLength(after.history.settingsHistory.records.length)
  })

  it('replaces a local copy of a removed word with the agreed one of the same version (example 62)', async () => {
    const removed = (plural: string) => ({ lexeme: makeLexeme({ lemma: 'oasis', forms: { pl: [plural] } }), version: '2026-12-01', inLexicon: false })
    for (const [local, other] of [['one', 'two'], ['two', 'one']] as const) {
      const storage = await phone()
      await storage.lexiconStore.saveLexeme(removed(local))
      const captured = await capture(storage)
      const merged = merge([captured.history, { ...laptop(), savedLexemes: [removed(other)] }])
      expect(await storage.syncRecords.commit(captured, merged, pending('p'))).toBe('committed')
      expect(await storage.lexiconStore.savedLexemes()).toEqual(expect.arrayContaining([removed('two')]))
      expect(merge([(await capture(storage)).history])).toEqual(merged)

      // The word is still missing from the next lexicon version.
      const version = '2026-12-02'
      const lexicon = { lexeme: async () => ({ kind: 'ok', value: null, version }) } as unknown as Lexicon
      expect((await refreshLexicon('fr', version, [], lexicon, storage.lexiconStore)).complete).toBe(true)
      expect(await storage.lexiconStore.savedLexemes()).toEqual(expect.arrayContaining([{ ...removed('two'), version }]))
    }
  })

  const edits: [string, (storage: IndexedDbStorage) => Promise<unknown>][] = [
    ['a review', storage => storage.appendEvent(review('d', 'n', 7))],
    ['a setting', storage => storage.updateSetting({ key: 'cardVisibility:n-card', value: 'active' })],
    ['a setting with history', storage => storage.updateSetting({ key: 'studySession', value: { size: 12, minimumNew: 3 } })],
    ['a lexeme at the same version', storage => storage.lexiconStore.saveLexeme(word('oasis', '2026-10-01', false))],
  ]
  it.each(edits)('writes nothing after %s from another window, then succeeds from a new capture (example 20)', async (_, edit) => {
    const name = `sync-commit-${++database}`
    const storage = await phone(name)
    const other = await open(name)
    const captured = await capture(storage)
    const merged = merge([captured.history, laptop()])
    await edit(other)
    const edited = await capture(storage)
    expect(edited.marker).not.toBe(captured.marker)
    const update = vi.fn(pending('p'))
    expect(await storage.syncRecords.commit(captured, merged, update)).toBe('changed')
    expect(update).not.toHaveBeenCalled()
    expect(await capture(storage)).toEqual(edited)

    expect(await storage.syncRecords.commit(edited, merge([edited.history, laptop()]), update)).toBe('committed')
    const { history } = await capture(storage)
    expect(eventIds(history.events)).toEqual([...eventIds(edited.history.events), 'c'])
    expect(history.settings).toEqual({ ...edited.history.settings, preferences: theme('dark').preferences })
  })

  it('keeps every review saved while commits are running', async () => {
    const name = `sync-commit-${++database}`
    const storage = await phone(name)
    const other = await open(name)
    const reviews = Array.from({ length: 8 }, (_, i) => review(`during-${i}`, 'n', 10 + i))
    const saving = (async () => { for (const event of reviews) await other.appendEvent(event) })()
    let result
    do {
      const captured = await capture(storage)
      result = await storage.syncRecords.commit(captured, merge([captured.history, laptop()]), pending('p'))
    } while (result !== 'committed')
    await saving
    const ids = eventIds(await storage.readEvents())
    expect([...ids].sort()).toEqual([...eventIds(base), 'b', 'c', ...eventIds(reviews)].sort())
  })

  // The writes run in this order: event, settings history, settings, two lexemes, exchange record.
  it.each([1, 2, 3, 4, 5, 6])('leaves nothing behind if storage fills at write %i (example 10)', async failing => {
    const storage = await phone()
    const captured = await capture(storage)
    const merged = merge([captured.history, laptop()])
    let writes = 0
    for (const method of ['add', 'put'] as const) {
      const original = IDBObjectStore.prototype[method]
      vi.spyOn(IDBObjectStore.prototype, method).mockImplementation(function (this: IDBObjectStore, ...args) {
        if (++writes === failing) throw new DOMException('Full', 'QuotaExceededError')
        return original.apply(this, args)
      })
    }
    await expect(storage.syncRecords.commit(captured, merged, pending('p'))).rejects.toMatchObject({ name: 'QuotaExceededError' })
    expect(writes).toBe(failing)
    vi.restoreAllMocks()
    expect(await capture(storage)).toEqual(captured)
    expect(await storage.syncRecords.commit(captured, merged, pending('p'))).toBe('committed')
  })

  it('rolls back if the transaction aborts after every write was accepted', async () => {
    const storage = await phone()
    const captured = await capture(storage)
    const original = IDBObjectStore.prototype.put
    vi.spyOn(IDBObjectStore.prototype, 'put').mockImplementation(function (this: IDBObjectStore, ...args) {
      const request = original.apply(this, args)
      if (this.name === 'sync') request.onsuccess = () => this.transaction.abort()
      return request
    })
    await expect(storage.syncRecords.commit(captured, merge([captured.history, laptop()]), pending('p'))).rejects.toThrow()
    vi.restoreAllMocks()
    expect(await capture(storage)).toEqual(captured)
  })

  it('refuses a merge that omits stored data or fails to update the exchange', async () => {
    const storage = await phone()
    const captured = await capture(storage)
    const merged = merge([captured.history, laptop()])
    const omissions: PortableHistory[] = [
      { ...merged, events: merged.events.filter(event => event.id !== 'b') },
      { ...merged, settings: theme('dark') },
      { ...merged, settingsHistory: laptop().settingsHistory },
      { ...merged, savedLexemes: laptop().savedLexemes },
      { ...merged, savedLexemes: [...laptop().savedLexemes, word('plage', '2026-09-01')] },
    ]
    for (const omission of omissions) await expect(storage.syncRecords.commit(captured, omission, pending('p'))).rejects.toThrow('omits local data')
    await expect(storage.syncRecords.commit(captured, merged, () => { throw new Error('stop') })).rejects.toThrow('stop')
    expect(await capture(storage)).toEqual(captured)
  })

  it('refuses a repaired store even if its history matches the capture', async () => {
    const name = 'sync-commit-repaired'
    const storage = await phone(name)
    const captured = await capture(storage)
    await repairStore(name, [])
    const update = vi.fn(pending('p'))
    expect(await storage.syncRecords.commit(captured, merge([captured.history, laptop()]), update)).toBe('repaired')
    expect(update).not.toHaveBeenCalled()
    expect(await capture(storage)).toEqual({ ...captured, repaired: true })
  })

  it('cannot refill a store that was removed and connected again', async () => {
    const name = `sync-commit-${++database}`
    const storage = await phone(name)
    const captured = await capture(storage)
    const merged = merge([captured.history, laptop()])
    storage.close()
    await purgeIndexedDbStorage(() => {}, name)
    const fresh = await open(name)
    expect(await fresh.syncRecords.commit(captured, merged, pending('p'))).toBe('disconnected')
    await fresh.syncRecords.connect('account')
    expect(await fresh.syncRecords.commit(captured, merged, pending('p'))).toBe('disconnected')
    expect(await capture(fresh)).toMatchObject({ exchange: { observed: [] }, history: { events: [], settings: {}, savedLexemes: [] } })
  })
})
