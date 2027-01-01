import 'fake-indexeddb/auto'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { watch } from 'vue'
import { createSyncService } from '../src/app/sync'
import type { Event } from '../src/core/events'
import type { AccessResult } from '../src/core/ports/SyncAccess'
import { defaultPreferences } from '../src/core/preferences'
import { systemClock } from '../src/infra/platform/sources'
import { createIndexedDbStorage, type IndexedDbStorage } from '../src/infra/storage/indexeddb'
import { createSyncLock } from '../src/infra/storage/syncLock'
import { reportError } from '../src/shared/reportError'
import { makeDeck, makeLexeme, makeNote } from './fixtures'
import { memoryLocks } from './memory-locks'
import { deck, noteWithCard, review, scheduler } from './restore-fixtures'
import { driveError, simulatedDrive, type Respond } from './simulated-drive'

vi.mock('../src/shared/reportError', () => ({ reportError: vi.fn() }))

const shared = [deck('deck', 0), ...noteWithCard('n', 1)]
const ids = (events: readonly Event[]) => events.map(event => event.id).sort()
let sequence = 0
const closers: (() => void)[] = []
afterEach(() => { for (const close of closers.splice(0)) close(); vi.clearAllMocks() })

type Drive = ReturnType<typeof simulatedDrive>

/** One window of an installation. Timers fire only through `elapse`. */
async function open(drive: Drive, { events = [], name = `sync-service-${++sequence}`, locks = memoryLocks() }: {
  events?: readonly Event[]; name?: string; locks?: LockManager
} = {}) {
  const storage = await createIndexedDbStorage(scheduler, name)
  if (events.length) await storage.appendEvents(events)
  const device = { online: true, account: 'account', access: undefined as string | undefined }
  const timers = new Map<() => void, number>()
  const resumed = new Set<() => void>()
  const fetch = vi.fn<Respond>(drive.respond)
  const access = {
    prepare: vi.fn(async () => true),
    request: vi.fn(async (): Promise<AccessResult> => {
      device.access = device.account
      return { kind: 'granted', accountId: device.account }
    }),
    hasAccess: (accountId: string) => device.access === accountId,
    tokenFor: (accountId: string) => device.access === accountId ? 'token-1' : undefined,
    discard: vi.fn(),
    forget: vi.fn(() => { device.access = undefined }),
  }
  const sync = await createSyncService({
    storage, scheduler, access, lock: createSyncLock(name, locks), clock: systemClock,
    ids: { generate: () => `generated-${++sequence}` },
    timers: { after(delay, action) { timers.set(action, delay); return () => { timers.delete(action) } } },
    lifecycle: { onResume(listener) { resumed.add(listener); return () => { resumed.delete(listener) } } },
    online: () => device.online, fetch: fetch as typeof globalThis.fetch, collection: 'history-test',
  })
  closers.push(() => { sync.stop(); storage.close() })
  return {
    name, locks, storage, sync, access, device, fetch, timers,
    eventIds: async () => ids(await storage.readEvents()),
    elapse() { for (const action of [...timers.keys()]) { timers.delete(action); action() } },
    resume() { for (const listener of resumed) listener() },
    settled: (kind: string) => vi.waitFor(() => expect(sync.state.outcome?.kind).toBe(kind)),
  }
}

describe('connecting', () => {
  it('contacts nobody before connecting, then publishes to this configuration only', async () => {
    const drive = simulatedDrive()
    const phone = await open(drive, { events: shared })
    phone.resume()
    await phone.storage.writeSettings({ preferences: defaultPreferences() })
    expect(phone.timers.size).toBe(2)
    phone.elapse()
    expect(await phone.sync.exchangeNow()).toEqual({ kind: 'notReady' })
    expect(phone.access.prepare).not.toHaveBeenCalled()
    expect(phone.access.request).not.toHaveBeenCalled()
    expect(phone.fetch).not.toHaveBeenCalled()

    expect((await phone.sync.connect()).kind).toBe('connected')
    await phone.settled('confirmed')
    expect([...drive.files.values()].map(file => file.appProperties)).toEqual([
      { collection: 'history-test', installationId: phone.sync.state.connection!.installationId },
    ])
  })

  it('ignores copies of the ordinary app in the same folder', async () => {
    const drive = simulatedDrive()
    drive.files.set('real', { id: 'real', name: 'history.json', version: 1, appProperties: { collection: 'history', installationId: 'other' }, contents: 'private' })
    const phone = await open(drive, { events: shared })
    await phone.sync.connect()
    await phone.settled('confirmed')
    expect(drive.files.get('real')).toMatchObject({ version: 1, contents: 'private' })
    expect(phone.fetch.mock.calls.filter(([url]) => url.includes('/files/real'))).toEqual([])
  })

  it('asks for access before touching storage, so the browser still allows the window', async () => {
    const phone = await open(simulatedDrive())
    const read = vi.spyOn(phone.storage.syncRecords, 'read')
    void phone.sync.connect()
    expect(phone.access.request).toHaveBeenCalledWith({ chooseAccount: true })
    expect(read).not.toHaveBeenCalled()
    await phone.settled('confirmed')
    const reconnected = phone.sync.connect()
    expect(phone.access.request).toHaveBeenLastCalledWith({ chooseAccount: false })
    await reconnected
  })

  it('keeps the connection after a relaunch but waits for access', async () => {
    const drive = simulatedDrive()
    const phone = await open(drive, { events: shared })
    await phone.sync.connect()
    await phone.settled('confirmed')
    const { connection, lastConfirmedAt } = phone.sync.state
    expect(phone.sync.state.outcome).toEqual({ kind: 'confirmed', at: lastConfirmedAt })
    phone.sync.stop()
    phone.storage.close()

    const reopened = await open(drive, { name: phone.name })
    expect(reopened.sync.state).toEqual({ connection, lastConfirmedAt, paused: true, joinNeeded: false, exchanging: false })
    expect(reopened.fetch).not.toHaveBeenCalled()
    reopened.device.account = 'someone else'
    expect(await reopened.sync.connect()).toEqual({ kind: 'differentAccount' })
    expect(await reopened.sync.exchangeNow()).toEqual({ kind: 'notReady' })
    expect(reopened.fetch).not.toHaveBeenCalled()
    reopened.device.account = 'account'
    expect(await reopened.sync.connect({ chooseAccount: true })).toEqual({ kind: 'connected', connection })
    await reopened.settled('confirmed')
  })
})

describe('joining existing history', () => {
  async function laptopBesidePhone() {
    const drive = simulatedDrive()
    const phone = await open(drive, { events: [...shared, review('p', 'n', 5)] })
    await phone.sync.connect()
    await phone.settled('confirmed')
    const laptop = await open(drive, { events: [...shared, review('l', 'n', 6)] })
    await laptop.sync.connect()
    await laptop.settled('joinUnconfirmed')
    return { drive, phone, laptop }
  }

  it('adds the history only after confirmation, and both devices converge', async () => {
    const { drive, phone, laptop } = await laptopBesidePhone()
    expect(await laptop.eventIds()).not.toContain('p')
    expect(drive.files.size).toBe(1)
    expect((await laptop.sync.confirmJoin()).kind).toBe('confirmed')
    expect(await laptop.eventIds()).toEqual(expect.arrayContaining(['l', 'p']))
    expect((await phone.sync.exchangeNow()).kind).toBe('confirmed')
    expect(await phone.eventIds()).toEqual(await laptop.eventIds())
  })

  it('exchanges again if an attempt from before the answer was still running', async () => {
    const { drive, laptop } = await laptopBesidePhone()
    let release: (() => void) | undefined
    laptop.fetch.mockImplementationOnce(async (url, init) => {
      await new Promise<void>(resolve => { release = resolve })
      return drive.respond(url, init)
    })
    void laptop.sync.exchangeNow()
    await vi.waitFor(() => expect(release).toBeDefined())
    const before = laptop.fetch.mock.calls.length
    const confirmed = laptop.sync.confirmJoin()
    await vi.waitFor(async () => expect((await laptop.storage.syncRecords.read())!.exchange.joined).toBe(true))
    expect(laptop.fetch).toHaveBeenCalledTimes(before)
    release!()
    expect((await confirmed).kind).toBe('confirmed')
  })

  it('leaves both sides alone and drops access after declining', async () => {
    const { drive, laptop } = await laptopBesidePhone()
    expect(await laptop.sync.declineJoin()).toBe(true)
    expect(laptop.sync.state.connection).toBeUndefined()
    expect(laptop.access.forget).toHaveBeenCalled()
    expect(await laptop.sync.exchangeNow()).toEqual({ kind: 'notReady' })
    expect(await laptop.eventIds()).not.toContain('p')
    expect(drive.files.size).toBe(1)
    expect(await laptop.sync.confirmJoin()).toEqual({ kind: 'disconnected' })
  })

  it('stays connected if it has already joined', async () => {
    const { laptop } = await laptopBesidePhone()
    await laptop.sync.confirmJoin()
    expect(await laptop.sync.declineJoin()).toBe(false)
    expect(laptop.sync.state.connection).toBeDefined()
    expect(laptop.access.forget).not.toHaveBeenCalled()
  })

  it('notices that another window declined', async () => {
    const { laptop } = await laptopBesidePhone()
    const other = await open(simulatedDrive(), { name: laptop.name })
    await other.sync.declineJoin()
    expect((await laptop.sync.exchangeNow()).kind).toBe('disconnected')
    expect(laptop.sync.state.connection).toBeUndefined()
    expect(laptop.sync.state.joinNeeded).toBe(false)
  })

  it('keeps the question through an exchange that says nothing about it', async () => {
    const { laptop } = await laptopBesidePhone()
    expect(laptop.sync.state.joinNeeded).toBe(true)
    laptop.fetch.mockRejectedValueOnce(new TypeError('offline'))
    expect((await laptop.sync.exchangeNow()).kind).toBe('unavailable')
    expect(laptop.sync.state.joinNeeded).toBe(true)
    laptop.device.access = undefined
    expect(await laptop.sync.confirmJoin()).toEqual({ kind: 'notReady' })
    expect(laptop.sync.state).toMatchObject({ joinNeeded: false, paused: true })
    await laptop.sync.connect()
    await laptop.settled('confirmed')
    expect(await laptop.eventIds()).toContain('p')
  })

  it('drops the question if another window added the history', async () => {
    const { drive, laptop } = await laptopBesidePhone()
    const other = await open(drive, { name: laptop.name, locks: laptop.locks })
    await other.sync.confirmJoin()
    expect(await laptop.sync.declineJoin()).toBe(false)
    expect(laptop.sync.state.joinNeeded).toBe(false)
  })

  it('does not ask again when an exchange from before the answer ends', async () => {
    const { drive, laptop } = await laptopBesidePhone()
    let release: (() => void) | undefined
    laptop.fetch.mockImplementationOnce(async (url, init) => {
      await new Promise<void>(resolve => { release = resolve })
      return drive.respond(url, init)
    })
    void laptop.sync.exchangeNow()
    await vi.waitFor(() => expect(release).toBeDefined())
    const asked: boolean[] = []
    const confirmed = laptop.sync.confirmJoin()
    await vi.waitFor(() => expect(laptop.sync.state.joinNeeded).toBe(false))
    const stop = watch(() => laptop.sync.state.joinNeeded, value => { asked.push(value) }, { flush: 'sync' })
    release!()
    await confirmed
    stop()
    expect(asked).toEqual([])
  })
})

describe('access', () => {
  it('pauses when access expires or Drive rejects it, and resumes after reconnecting', async () => {
    const drive = simulatedDrive()
    const phone = await open(drive, { events: shared })
    await phone.sync.connect()
    expect(phone.sync.state).toMatchObject({ paused: false, exchanging: true })
    await phone.settled('confirmed')
    expect(phone.sync.state.exchanging).toBe(false)

    phone.device.access = undefined
    await phone.sync.refresh()
    expect(phone.sync.state.paused).toBe(true)
    await phone.storage.appendEvent(review('waiting', 'n', 5))
    await phone.sync.connect()
    expect(phone.sync.state.paused).toBe(false)
    await vi.waitFor(() => expect([...drive.files.values()][0]!.contents).toContain('"waiting"'))
    await vi.waitFor(() => expect(phone.sync.state.exchanging).toBe(false))

    phone.access.discard.mockImplementation(() => { phone.device.access = undefined })
    phone.fetch.mockResolvedValueOnce(driveError(401, 'authError'))
    await phone.sync.exchangeNow()
    expect(phone.sync.state).toMatchObject({ paused: true, exchanging: false })
  })

  it('notices a connection made in another window', async () => {
    const drive = simulatedDrive()
    const first = await open(drive)
    const second = await open(drive, { name: first.name, locks: first.locks })
    await first.sync.connect()
    await first.settled('confirmed')
    await second.sync.refresh()
    expect(second.sync.state).toMatchObject({ connection: first.sync.state.connection, paused: true })
  })
})

describe('last confirmed time', () => {
  it('stays after an uncertain upload, then moves on once the next exchange recovers', async () => {
    const drive = simulatedDrive()
    const phone = await open(drive, { events: shared })
    await phone.sync.connect()
    await phone.settled('confirmed')
    const first = phone.sync.state.lastConfirmedAt!
    await phone.storage.appendEvent(review('r1', 'n', 5))

    // Drive stores the upload, but its answer never arrives.
    phone.fetch.mockImplementation(async (url, init) => {
      const response = await drive.respond(url, init)
      if (init.method === 'PUT') throw new TypeError('connection lost')
      return response
    })
    expect((await phone.sync.exchangeNow()).kind).toBe('unconfirmed')
    expect([...drive.files.values()][0]!.contents).toContain('"r1"')
    expect(phone.sync.state.lastConfirmedAt).toBe(first)
    await phone.sync.refresh()
    expect(phone.sync.state).toMatchObject({ lastConfirmedAt: first, outcome: { kind: 'unconfirmed' } })

    phone.fetch.mockImplementation(drive.respond)
    expect((await phone.sync.exchangeNow()).kind).toBe('confirmed')
    expect(phone.sync.state.lastConfirmedAt! > first).toBe(true)
  })

  it('replaces a failure once another window has succeeded later, but not before', async () => {
    const drive = simulatedDrive()
    const first = await open(drive, { events: shared })
    await first.sync.connect()
    await first.settled('confirmed')
    const second = await open(drive, { name: first.name, locks: first.locks })
    await second.sync.connect()
    await second.settled('confirmed')

    // The first window has not seen this success, and its own failure comes later.
    const before = second.sync.state.lastConfirmedAt!
    await vi.waitFor(() => expect(systemClock.now() > before).toBe(true))
    first.fetch.mockRejectedValueOnce(new TypeError('offline'))
    expect((await first.sync.exchangeNow()).kind).toBe('unavailable')
    await first.sync.refresh()
    expect(first.sync.state).toMatchObject({ lastConfirmedAt: before, outcome: { kind: 'unavailable' } })

    let release!: () => void
    second.fetch.mockImplementationOnce(async (url, init) => {
      await new Promise<void>(resolve => { release = resolve })
      return drive.respond(url, init)
    })
    const running = second.sync.exchangeNow()
    await vi.waitFor(() => expect(release).toBeDefined())
    expect((await first.sync.exchangeNow()).kind).toBe('busy')
    expect(first.sync.state.lastConfirmedAt).toBe(before)
    await vi.waitFor(() => expect(systemClock.now() > before).toBe(true))
    release()
    await running
    await first.sync.refresh()
    const at = second.sync.state.lastConfirmedAt!
    expect(at > before).toBe(true)
    expect(first.sync.state).toMatchObject({ lastConfirmedAt: at, outcome: { kind: 'confirmed', at } })
  })
})

describe('local changes', () => {
  async function connected(events: readonly Event[] = shared) {
    const drive = simulatedDrive()
    const phone = await open(drive, { events })
    await phone.sync.connect()
    await phone.settled('confirmed')
    return { drive, phone }
  }

  it('waits for the quiet delay outside a session and for its end inside one', async () => {
    const { drive, phone } = await connected()
    const contents = () => [...drive.files.values()][0]!.contents
    await phone.storage.appendEvent(review('r1', 'n', 5))
    expect([...phone.timers.values()].sort()).toEqual([30_000, 300_000])
    phone.elapse()
    await vi.waitFor(() => expect(contents()).toContain('"r1"'))
    await phone.sync.exchangeNow()

    phone.sync.sessionStarted()
    await phone.storage.appendEvent(review('r2', 'n', 6))
    expect(phone.timers.size).toBe(0)
    expect(contents()).not.toContain('"r2"')
    phone.sync.sessionEnded()
    await vi.waitFor(() => expect(contents()).toContain('"r2"'))
  })

  it('does not treat additions from an exchange as local changes', async () => {
    const { drive } = await connected([...shared, review('p', 'n', 5)])
    const laptop = await open(drive, { events: shared })
    await laptop.sync.connect()
    await laptop.settled('joinUnconfirmed')
    await laptop.sync.confirmJoin()
    expect(await laptop.eventIds()).toContain('p')
    expect(laptop.timers.size).toBe(0)
  })

  it('reports a storage failure, and does nothing more once stopped', async () => {
    const { phone } = await connected()
    const error = new Error('closed')
    vi.spyOn(phone.storage.syncRecords, 'capture').mockRejectedValueOnce(error)
    expect(await phone.sync.exchangeNow()).toEqual({ kind: 'failed', error })
    expect(reportError).toHaveBeenCalledWith('Exchange sync history', error)

    phone.sync.stop()
    phone.fetch.mockClear()
    await phone.storage.appendEvent(review('late', 'n', 9))
    phone.resume()
    expect(phone.timers.size).toBe(0)
    expect(phone.fetch).not.toHaveBeenCalled()
    expect(phone.access.forget).toHaveBeenCalled()
  })
})

describe('reporting local writes', () => {
  async function watched() {
    const storage: IndexedDbStorage = await createIndexedDbStorage(scheduler, `sync-service-${++sequence}`)
    closers.push(() => storage.close())
    await storage.appendEvents(shared)
    const changed = vi.fn()
    storage.onLocalChange(changed)
    const [note] = await storage.readNotes()
    return { storage, changed, note: note! }
  }
  const time = '2026-02-01T00:00:00.000Z'
  const word = { lexeme: makeLexeme({ lemma: 'oasis' }), version: '2026-10-01', inLexicon: true }

  it.each<[string, (each: Awaited<ReturnType<typeof watched>>) => Promise<unknown>]>([
    ['an event', ({ storage }) => storage.appendEvent(review('r', 'n', 5))],
    ['study changes', ({ storage }) => storage.appendStudyChanges(() => [review('r', 'n', 5)])],
    ['a deck', ({ storage }) => storage.appendDeckChange({ kind: 'create', deck: { ...(deck('other', 2, 'de') as Extract<Event, { type: 'deckChanged' }>).deck, id: 'other', name: 'Other' } }, 'd2', time)],
    ['a note edit', ({ storage, note }) => storage.appendNoteEdit(note, { ...note, meaning: 'changed' }, 'e', time)],
    ['a note and card edit', ({ storage, note }) => storage.appendNoteCardEdit(note, { ...note, meaning: 'changed' }, 'e', time, [])],
    ['a note deletion', ({ storage, note }) => storage.appendNoteDeletion(note, 'e', time)],
    ['settings', ({ storage }) => storage.writeSettings({ preferences: defaultPreferences() })],
    ['a saved lexeme', ({ storage }) => storage.lexiconStore.saveLexeme(word)],
  ])('reports %s once it commits', async (_, write) => {
    const each = await watched()
    await write(each)
    expect(each.changed).toHaveBeenCalledTimes(1)
  })

  it('stays silent when nothing was written', async () => {
    const { storage, changed, note } = await watched()
    await storage.appendStudyChanges(() => [])
    await expect(storage.appendNoteEdit({ ...note, meaning: 'stale' }, note, 'e', time)).rejects.toThrow()
    await storage.lexiconStore.saveCheck('missing', { version: '1', cleanedText: { kind: 'word', text: 'x' } as never, candidateIds: [] })
    await storage.lexiconStore.recordRefresh('fr', '1', { changed: 1, newlyMatched: 0, complete: false })
    expect(changed).not.toHaveBeenCalled()
  })
})

describe('resolving conflicts', () => {
  const original = makeNote({ id: 'n', targetText: 'front n', meaning: 'back n' })
  const both = { ...original, targetText: 'salut', meaning: 'hi' }
  const dark = { preferences: { ...defaultPreferences(), theme: 'dark' as const } }

  /** The laptop has changed the meaning and published it. The phone has changed the wording. */
  async function disagreeing() {
    const drive = simulatedDrive()
    const phone = await open(drive, { events: shared })
    await phone.sync.connect()
    await phone.settled('confirmed')
    const laptop = await open(drive, { events: shared })
    await laptop.sync.connect()
    await laptop.settled('joinUnconfirmed')
    await laptop.sync.confirmJoin()
    await laptop.storage.appendNoteEdit(original, { ...original, meaning: 'hi' }, 'meaning', '2026-02-01T00:00:00.000Z')
    expect((await laptop.sync.exchangeNow()).kind).toBe('confirmed')
    await phone.storage.appendNoteEdit(original, { ...original, targetText: 'salut' }, 'wording', '2026-02-02T00:00:00.000Z')
    expect((await phone.sync.exchangeNow()).kind).toBe('choices')
    const contents = () => [...drive.files.values()].map(file => file.contents)
    const answer = () => ({ basis: phone.sync.state.question!.basis, optionIds: [], notes: [both] })
    return { drive, phone, laptop, contents, answer }
  }

  it('writes nothing until confirmed, then both devices converge without asking again (example 32)', async () => {
    const { phone, laptop, contents, answer } = await disagreeing()
    const before = [contents(), await phone.storage.syncRecords.capture()]
    expect((await phone.sync.exchangeNow()).kind).toBe('choices')
    expect([contents(), await phone.storage.syncRecords.capture()]).toEqual(before)

    expect((await phone.sync.resolve(answer())).kind).toBe('confirmed')
    expect(phone.sync.state.question).toBeUndefined()
    for (const { sync } of [laptop, phone, laptop]) expect((await sync.exchangeNow()).kind).toBe('confirmed')
    for (const device of [phone, laptop]) {
      expect(await device.storage.readNotes()).toEqual([both])
      expect(await device.eventIds()).toEqual(expect.arrayContaining(['meaning', 'wording']))
    }
    expect(await phone.eventIds()).toEqual(await laptop.eventIds())
  })

  it('asks again with the new versions if one changed, without writing (example 47)', async () => {
    const { phone, laptop, contents, answer } = await disagreeing()
    const stale = answer()
    await laptop.storage.appendNoteEdit({ ...original, meaning: 'hi' }, { ...original, meaning: 'hey' }, 'later', '2026-02-03T00:00:00.000Z')
    await laptop.sync.exchangeNow()
    const before = [contents(), await phone.storage.syncRecords.capture()]
    expect((await phone.sync.resolve(stale)).kind).toBe('choices')
    expect([contents(), await phone.storage.syncRecords.capture()]).toEqual(before)
    expect(phone.sync.state.question!.basis).not.toBe(stale.basis)
    expect(phone.sync.state.question!.notes[0]!.versions.map(({ note }) => note.meaning)).toEqual(['back n', 'hey'])
    expect((await phone.sync.resolve(answer())).kind).toBe('confirmed')
  })

  it('keeps the question but no answer when offline, unreachable or paused (example 48)', async () => {
    const { phone, answer } = await disagreeing()
    const choices = answer()
    phone.device.online = false
    expect(await phone.sync.resolve(choices)).toEqual({ kind: 'notReady' })
    phone.device.online = true
    phone.fetch.mockRejectedValueOnce(new TypeError('offline'))
    expect((await phone.sync.resolve(choices)).kind).toBe('unavailable')
    phone.device.access = undefined
    expect(await phone.sync.resolve(choices)).toEqual({ kind: 'notReady' })
    expect(phone.sync.state).toMatchObject({ paused: true, question: { basis: choices.basis } })

    // Nobody is waiting for those answers any more, so reconnecting only asks.
    await phone.sync.connect()
    await phone.settled('choices')
    expect(await phone.storage.readNotes()).toEqual([{ ...original, targetText: 'salut' }])
    expect((await phone.sync.resolve(choices)).kind).toBe('confirmed')
  })

  it('keeps the question while a copy is missing from Drive', async () => {
    const { drive, phone, answer } = await disagreeing()
    const choices = answer()
    const [id, file] = [...drive.files][0]!
    drive.files.delete(id)
    expect((await phone.sync.resolve(choices)).kind).toBe('discoveryProblem')
    expect(phone.sync.state.question!.basis).toBe(choices.basis)
    drive.files.set(id, file)
    expect((await phone.sync.resolve(choices)).kind).toBe('confirmed')
  })

  it('exchanges again if one that began without the answers was still running', async () => {
    const { drive, phone, answer } = await disagreeing()
    let release: (() => void) | undefined
    phone.fetch.mockImplementationOnce(async (url, init) => {
      await new Promise<void>(resolve => { release = resolve })
      return drive.respond(url, init)
    })
    void phone.sync.exchangeNow()
    await vi.waitFor(() => expect(release).toBeDefined())
    const resolved = phone.sync.resolve(answer())
    release!()
    expect((await resolved).kind).toBe('confirmed')
    expect(await phone.storage.readNotes()).toEqual([both])
  })

  it('waits for an automatic repeat that carries the answers', async () => {
    const { drive, phone, answer } = await disagreeing()
    const gates: (() => void)[] = []
    const wait = () => new Promise<void>(resolve => { gates.push(resolve) })
    phone.fetch.mockImplementationOnce(async () => { await wait(); throw new TypeError('offline') })
      .mockImplementationOnce(async (url, init) => { await wait(); return drive.respond(url, init) })
    void phone.sync.exchangeNow()
    await vi.waitFor(() => expect(gates).toHaveLength(1))
    const settled = vi.fn()
    const resolved = phone.sync.resolve(answer())
    void resolved.then(settled)
    gates[0]!()
    await vi.waitFor(() => expect(gates).toHaveLength(2))
    await new Promise(resolve => { setTimeout(resolve, 20) })
    expect(settled).not.toHaveBeenCalled()
    gates[1]!()
    expect((await resolved).kind).toBe('confirmed')
    expect(await phone.storage.readNotes()).toEqual([both])
  })

  it('does not ask again once the decision is stored, even if publishing it fails', async () => {
    const { drive, phone, answer } = await disagreeing()
    phone.fetch.mockImplementation(async (url, init) => init.method === 'PUT' ? driveError(403, 'storageQuotaExceeded') : drive.respond(url, init))
    expect((await phone.sync.resolve(answer())).kind).toBe('storageFull')
    expect(phone.sync.state).toMatchObject({ question: undefined, outcome: { kind: 'storageFull' } })
    expect(await phone.storage.readNotes()).toEqual([both])
    phone.fetch.mockImplementation(drive.respond)
    expect((await phone.sync.exchangeNow()).kind).toBe('confirmed')
  })

  it('drops the question once another window or device has answered it', async () => {
    const { drive, phone, answer } = await disagreeing()
    const other = await open(drive, { name: phone.name, locks: phone.locks })
    await other.sync.connect()
    await other.settled('choices')
    expect((await other.sync.resolve(answer())).kind).toBe('confirmed')
    await phone.sync.refresh()
    expect(phone.sync.state).toMatchObject({ question: undefined, outcome: { kind: 'confirmed' } })
  })

  it('keeps reviews pending through a session and a cancelled question (examples 17, 20, 21, 50)', async () => {
    const { phone, contents, answer } = await disagreeing()
    phone.sync.sessionStarted()
    await phone.storage.appendEvent(review('r1', 'n', 5))
    // A trigger during the session checks again without storing or asking anything new.
    expect((await phone.sync.exchangeNow()).kind).toBe('choices')
    await phone.storage.appendEvent(review('r2', 'n', 6))
    phone.fetch.mockClear()
    phone.sync.sessionEnded()
    expect(phone.timers.size).toBe(0)
    expect(phone.fetch).not.toHaveBeenCalled()
    expect(contents().join()).not.toContain('"r1"')
    expect(await phone.eventIds()).toEqual(expect.arrayContaining(['r1', 'r2']))

    expect((await phone.sync.resolve(answer())).kind).toBe('confirmed')
    expect(contents().some(text => text.includes('"r1"') && text.includes('"r2"'))).toBe(true)
    expect(phone.timers.size).toBe(0)
  })

  it.each(['laptop', 'phone'] as const)('settles a note deleted on the %s and changed on the other device, either way (example 51)', async deletedOn => {
    for (const keep of [true, false]) {
      const drive = simulatedDrive()
      const phone = await open(drive, { events: shared })
      await phone.sync.connect()
      await phone.settled('confirmed')
      const laptop = await open(drive, { events: shared })
      await laptop.sync.connect()
      await laptop.settled('joinUnconfirmed')
      await laptop.sync.confirmJoin()
      const [remover, editor] = deletedOn === 'laptop' ? [laptop, phone] : [phone, laptop]
      const changed = { ...original, meaning: 'hi' }
      await remover.storage.appendNoteDeletion(original, 'gone', '2026-02-01T00:00:00.000Z')
      await editor.storage.appendEvent(review('r', 'n', 5))
      await editor.storage.appendNoteEdit(original, changed, 'meaning', '2026-02-02T00:00:00.000Z')
      const { cards } = await editor.storage.readLibrary()
      expect((await laptop.sync.exchangeNow()).kind).toBe('confirmed')

      const before = [...drive.files.values()].map(file => file.contents)
      const local = await phone.storage.readEvents()
      expect((await phone.sync.exchangeNow()).kind).toBe('choices')
      expect([...drive.files.values()].map(file => file.contents)).toEqual(before)
      expect(await phone.storage.readEvents()).toEqual(local)
      const { basis, notes } = phone.sync.state.question!
      expect(notes[0]!.deletion!.sources.includes(0)).toBe(deletedOn === 'phone')

      expect((await phone.sync.resolve({ basis, optionIds: [], notes: [keep ? changed : null] })).kind).toBe('confirmed')
      for (const { sync } of [laptop, phone, laptop]) expect((await sync.exchangeNow()).kind).toBe('confirmed')
      for (const { storage } of [phone, laptop]) {
        const library = await storage.readLibrary()
        expect([library.notes, library.cards]).toEqual(keep ? [[changed], cards] : [[], []])
        expect(library.reviews).toHaveLength(1)
        expect(ids(await storage.readEvents())).toEqual(expect.arrayContaining(['gone', 'meaning', 'r']))
      }
    }
  })

  it('combines two deletions, or a deletion and a review, without asking (examples 54 and 55)', async () => {
    for (const both of [true, false]) {
      const drive = simulatedDrive()
      const phone = await open(drive, { events: shared })
      await phone.sync.connect()
      await phone.settled('confirmed')
      const laptop = await open(drive, { events: shared })
      await laptop.sync.connect()
      await laptop.settled('joinUnconfirmed')
      await laptop.sync.confirmJoin()
      await phone.storage.appendNoteDeletion(original, 'gone', '2026-02-01T00:00:00.000Z')
      if (both) await laptop.storage.appendNoteDeletion(original, 'again', '2026-02-02T00:00:00.000Z')
      else await laptop.storage.appendEvent(review('r', 'n', 5))
      for (const { sync } of [laptop, phone, laptop]) expect((await sync.exchangeNow()).kind).toBe('confirmed')
      for (const { storage } of [phone, laptop]) {
        expect(await storage.readNotes()).toEqual([])
        expect(ids(await storage.readEvents())).toEqual([...ids(shared), 'gone', both ? 'again' : 'r'].sort())
      }
    }
  })

  it('carries card changes between devices without asking (examples 57 to 59 and 61)', async () => {
    const key = 'cardVisibility:n-card' as const
    const drive = simulatedDrive()
    const phone = await open(drive, { events: shared })
    await phone.storage.writeSettings({ [key]: 'suspended' })
    await phone.sync.connect()
    await phone.settled('confirmed')
    const laptop = await open(drive, { events: shared })
    await laptop.sync.connect()
    await laptop.settled('joinUnconfirmed')
    await laptop.sync.confirmJoin()
    const converge = async (value: string) => {
      for (const { sync } of [phone, laptop, phone]) expect((await sync.exchangeNow()).kind).toBe('confirmed')
      for (const { storage } of [phone, laptop]) expect((await storage.readSettings())[key]).toBe(value)
    }
    await converge('suspended')
    await phone.storage.updateSetting({ key, value: 'active' })
    await converge('active')
    await phone.storage.updateSetting({ key, value: 'suspended' })
    await laptop.storage.updateSetting({ key, value: '2099-01-01T00:00:00.000Z' })
    await converge('suspended')
    await laptop.storage.updateSetting({ key, value: 'active' })
    await converge('active')
  })

  it('settles a setting and a note in one exchange (example 46)', async () => {
    const { phone, laptop } = await disagreeing()
    for (const each of [phone, laptop]) await each.storage.writeSettings(dark)
    await laptop.storage.writeSettings({ preferences: defaultPreferences() })
    await laptop.sync.exchangeNow()
    await phone.sync.exchangeNow()
    const { basis, conflicts, notes } = phone.sync.state.question!
    expect([conflicts.map(({ key }) => key), notes.length]).toEqual([['theme'], 1])
    const light = conflicts[0]!.options.find(option => option.value === 'light')!
    expect((await phone.sync.resolve({ basis, optionIds: [light.id], notes: [both] })).kind).toBe('confirmed')
    expect((await laptop.sync.exchangeNow()).kind).toBe('confirmed')
    for (const { storage } of [phone, laptop]) {
      expect(await storage.readSettings()).toMatchObject({ preferences: { theme: 'light' } })
      expect(await storage.readNotes()).toEqual([both])
    }
  })
})

describe('decks changed on two devices', () => {
  it('finishes without a question and shows the same decks on both (examples 63 to 66)', async () => {
    const drive = simulatedDrive()
    const time = (minute: number) => `2026-02-01T00:${String(minute).padStart(2, '0')}:00.000Z`
    const spare = makeDeck({ id: 'spare', name: 'Spare' })
    const phone = await open(drive, { events: shared })
    await phone.storage.appendDeckChange({ kind: 'create', deck: spare }, 'spare', time(1))
    await phone.sync.connect()
    await phone.settled('confirmed')
    // Its own Default has other languages.
    const laptop = await open(drive, { events: [deck('italian', 2, 'it'), ...noteWithCard('l', 3), review('l-review', 'l', 4)] })
    await laptop.sync.connect()
    await laptop.settled('joinUnconfirmed')
    expect((await laptop.sync.confirmJoin())).toBeDefined()
    await laptop.settled('confirmed')
    await phone.sync.exchangeNow()
    expect(await phone.storage.readLibrary()).toEqual(await laptop.storage.readLibrary())

    await phone.storage.appendDeckChange({ kind: 'delete', expected: spare }, 'delete', time(5))
    await phone.storage.appendDeckChange({ kind: 'create', deck: makeDeck({ id: 'p', name: 'Travel' }) }, 'p', time(6))
    await laptop.storage.appendEvent({ id: 'late', schemaVersion: 1, timestamp: time(7), type: 'noteAdded', note: makeNote({ id: 'late', deckId: 'spare' }) })
    await laptop.storage.appendDeckChange({ kind: 'create', deck: makeDeck({ id: 'l', name: 'Travel' }) }, 'l', time(8))
    for (const each of [phone, laptop, phone]) expect(await each.sync.exchangeNow()).toMatchObject({ kind: 'confirmed' })
    const library = await phone.storage.readLibrary()
    expect(library).toEqual(await laptop.storage.readLibrary())
    expect(library.decks.map(({ id, name }) => [id, name])).toEqual([
      ['default-fr-en', 'Default'], ['default-it-en', 'Italian'], ['spare', 'Spare'], ['p', 'Travel'], ['l', 'Travel 2'],
    ])
    expect(library.notes.map(note => [note.id, note.deckId])).toEqual([['n', 'default-fr-en'], ['l', 'default-it-en'], ['late', 'spare']])
    expect(library.reviews).toHaveLength(1)
  })
})
