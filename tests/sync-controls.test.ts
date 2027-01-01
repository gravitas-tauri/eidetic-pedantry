// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createApp, nextTick, shallowReactive } from 'vue'
import { createMemoryHistory, createRouter } from 'vue-router'
import App from '../src/App.vue'
import { createServices, type Services } from '../src/app/providers'
import { routes } from '../src/app/router'
import type { SyncService } from '../src/app/sync'
import SyncControls from '../src/app/SyncControls.vue'
import { ReplayError, type Event } from '../src/core/events'
import type { AuthoriseResult } from '../src/core/sync/access'
import type { SyncOutcome } from '../src/core/sync/triggers'
import { createFsrsScheduler } from '../src/infra/scheduler/fsrs'
import { createMemoryStorage } from '../src/infra/storage/memory'
import { reportError } from '../src/shared/reportError'

vi.mock('../src/app/providers', async original => ({
  ...await original<typeof import('../src/app/providers')>(),
  createServices: vi.fn(),
}))
vi.mock('../src/shared/reportError', () => ({ reportError: vi.fn() }))

let cleanup = () => {}
afterEach(() => { cleanup(); vi.clearAllMocks() })

const connection = { installationId: 'phone', accountId: 'account' }
const at = '2027-01-01T15:20:00.000Z'
const synced = `Last synced ${new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(at))}.`
const unconnected = { paused: false, joinNeeded: false, exchanging: false }

function fakeSync(initial: Partial<SyncService['state']> = {}) {
  const state = shallowReactive<{ -readonly [K in keyof SyncService['state']]: SyncService['state'][K] }>({ ...unconnected, ...initial })
  const sync = {
    state,
    refresh: vi.fn(async () => {}),
    prepare: vi.fn(async () => true),
    connect: vi.fn<SyncService['connect']>(),
    cancelConnect: vi.fn(),
    confirmJoin: vi.fn<SyncService['confirmJoin']>(),
    declineJoin: vi.fn<SyncService['declineJoin']>(),
    exchangeNow: vi.fn<SyncService['exchangeNow']>(), sessionStarted: vi.fn(), sessionEnded: vi.fn(), stop: vi.fn(),
  } satisfies SyncService
  return sync
}

/** The real app frame and Settings page, so that focus and return routes are the ones people get. */
async function mount(sync?: ReturnType<typeof fakeSync>, path = '/data') {
  const scheduler = createFsrsScheduler()
  vi.mocked(createServices).mockResolvedValueOnce({
    storage: createMemoryStorage(scheduler), scheduler,
    clock: { now: () => '2027-01-01T00:00:00.000Z' }, ids: { generate: () => 'unused' },
    ...(sync && { sync, syncControls: SyncControls }),
  } as Services)
  const router = createRouter({ history: createMemoryHistory(), routes })
  await router.push(path)
  const root = document.createElement('div')
  document.body.append(root)
  const app = createApp(App).use(router)
  app.mount(root)
  cleanup = () => { app.unmount(); root.remove() }
  await vi.waitFor(() => expect(root.querySelector('[data-dialog=theme]')).not.toBeNull())

  const row = () => root.querySelector<HTMLButtonElement>('[data-dialog=sync]')!
  const dialog = () => root.querySelector<HTMLDialogElement>('dialog')
  const buttons = () => [...dialog()!.querySelectorAll('button')].map(item => item.textContent!.trim())
  return {
    root, router, row, dialog, buttons,
    detail: () => row().querySelector('.list-row-detail')!.textContent,
    problem: () => dialog()!.querySelector('[role=alert]')!.textContent,
    status: () => dialog()!.querySelector('p[role=status]')!.textContent,
    message: () => dialog()!.querySelector('.sync-message'),
    async open() {
      row().focus()
      row().click()
      await vi.waitFor(() => expect(dialog()).not.toBeNull())
      await nextTick()
    },
    /** Focus and activate, as a tap or key press does. */
    async press(label: string) {
      const button = [...dialog()!.querySelectorAll('button')].find(item => item.textContent!.trim() === label)
      if (!button) throw new Error(`No ${label} among ${buttons().join(', ')}`)
      button.focus()
      button.click()
      await nextTick()
      return button
    },
    closed: () => vi.waitFor(() => { expect(dialog()).toBeNull(); expect(document.activeElement).toBe(row()) }),
  }
}

/** A promise settled by the test, for Google's window or a transfer. */
function held<T>() {
  let settle!: (value: T) => void
  const promise = new Promise<T>(resolve => { settle = resolve })
  return { promise, settle }
}

describe('without sync', () => {
  it('shows no controls and closes their address', async () => {
    const page = await mount(undefined, '/data/sync')
    await vi.waitFor(() => expect(page.router.currentRoute.value.name).toBe('data'))
    expect(page.row()).toBeNull()
    expect(page.root.textContent).toContain('stay on this device')
  })
})

describe('connecting', () => {
  it('contacts nobody until asked, then opens Google from its own tap', async () => {
    const sync = fakeSync()
    const page = await mount(sync)
    expect(page.detail()).toBe('Not connected')
    await page.open()
    expect(page.buttons()).toEqual(['Cancel', 'Continue'])
    expect(sync.prepare).not.toHaveBeenCalled()
    await page.press('Cancel')
    await page.closed()
    expect(sync.prepare).not.toHaveBeenCalled()
    expect(sync.cancelConnect).not.toHaveBeenCalled()

    await page.open()
    const button = await page.press('Continue')
    await vi.waitFor(() => expect(page.buttons()).toEqual(['Cancel', 'Choose Google account']))
    expect(document.activeElement).toBe(button)
    expect(sync.connect).not.toHaveBeenCalled()

    const google = held<AuthoriseResult>()
    sync.connect.mockReturnValueOnce(google.promise)
    button.click()
    // Called within the tap itself.
    expect(sync.connect).toHaveBeenCalledWith({ chooseAccount: true })
    await nextTick()
    expect(page.status()).toBe('Waiting for Google…')
    button.click()
    expect(sync.connect).toHaveBeenCalledTimes(1)

    Object.assign(sync.state, { connection, exchanging: true })
    google.settle({ kind: 'connected', connection })
    await vi.waitFor(() => expect(page.status()).toBe('Connected to Google Drive. Syncing…'))
    expect(page.buttons()).toEqual(['Close', 'Sync now'])
    expect(document.activeElement).toBe(page.message())
    Object.assign(sync.state, { exchanging: false, lastConfirmedAt: at, outcome: { kind: 'confirmed', at } })
    await nextTick()
    expect(page.status()).toBe(`Connected to Google Drive. ${synced}`)
    await page.press('Close')
    await page.closed()
    expect(page.detail()).toBe(synced)
    expect(page.root.textContent).not.toContain('stay on this device')
  })

  it.each<[AuthoriseResult['kind'], string]>([
    ['cancelled', 'cancelled'], ['refused', 'did not give permission'], ['blocked', 'Allow pop-ups'],
    ['unverified', 'did not identify the account'], ['unavailable', 'could not be reached'],
  ])('explains %s and allows another attempt in place', async (kind, text) => {
    const sync = fakeSync()
    sync.connect.mockResolvedValueOnce({ kind } as AuthoriseResult)
    const page = await mount(sync)
    await page.open()
    await page.press('Continue')
    await vi.waitFor(() => expect(page.buttons()).toContain('Choose Google account'))
    const button = await page.press('Choose Google account')
    await vi.waitFor(() => expect(page.problem()).toContain(text))
    expect(page.problem()).toContain('Nothing was transferred.')
    expect(document.activeElement).toBe(button)
    expect(button.getAttribute('aria-disabled')).toBe('false')
    sync.connect.mockReturnValueOnce(held<AuthoriseResult>().promise)
    button.click()
    await nextTick()
    expect(page.problem()).toBe('')
    expect(sync.connect).toHaveBeenCalledTimes(2)
  })

  it('reports a local failure without leaving the dialog stuck', async () => {
    const sync = fakeSync()
    const error = new Error('closed')
    sync.connect.mockRejectedValueOnce(error)
    const page = await mount(sync)
    await page.open()
    await page.press('Continue')
    await vi.waitFor(() => expect(page.buttons()).toContain('Choose Google account'))
    const button = await page.press('Choose Google account')
    await vi.waitFor(() => expect(page.problem()).toContain('Could not save the connection'))
    expect(button.getAttribute('aria-disabled')).toBe('false')
    expect(reportError).toHaveBeenCalledWith('Connect sync', error)
  })

  it('abandons the request when the dialog closes while Google is open', async () => {
    const sync = fakeSync()
    sync.connect.mockReturnValueOnce(held<AuthoriseResult>().promise)
    const page = await mount(sync)
    await page.open()
    await page.press('Continue')
    await vi.waitFor(() => expect(page.buttons()).toContain('Choose Google account'))
    await page.press('Choose Google account')
    page.dialog()!.dispatchEvent(new Event('cancel', { cancelable: true }))
    await page.closed()
    expect(sync.cancelConnect).toHaveBeenCalledTimes(1)
    expect(page.detail()).toBe('Not connected')
  })
})

describe('existing history', () => {
  const asked = { connection, joinNeeded: true }

  it('keeps the question until it is answered, then adds the history once', async () => {
    const sync = fakeSync(asked)
    const page = await mount(sync)
    expect(page.detail()).toBe('Choose whether to add existing history')
    await page.open()
    expect(page.buttons()).toEqual(['Stay disconnected', 'Add history'])
    page.dialog()!.dispatchEvent(new Event('cancel', { cancelable: true }))
    await page.closed()
    expect(sync.confirmJoin).not.toHaveBeenCalled()
    expect(sync.declineJoin).not.toHaveBeenCalled()

    await page.open()
    const transfer = held<Awaited<ReturnType<SyncService['confirmJoin']>>>()
    sync.confirmJoin.mockReturnValueOnce(transfer.promise)
    const add = await page.press('Add history')
    add.click()
    expect(sync.confirmJoin).toHaveBeenCalledTimes(1)
    Object.assign(sync.state, { joinNeeded: false, exchanging: true })
    await vi.waitFor(() => expect(page.status()).toContain('Syncing…'))
    await vi.waitFor(() => expect(document.activeElement).toBe(page.message()))
    Object.assign(sync.state, { exchanging: false, outcome: { kind: 'unavailable' } })
    transfer.settle({ kind: 'unavailable' })
    await vi.waitFor(() => expect(page.status()).toContain('Google Drive could not be used. Your changes stay on this device.'))
  })

  it('closes after declining', async () => {
    const sync = fakeSync(asked)
    sync.declineJoin.mockImplementationOnce(async () => {
      Object.assign(sync.state, { connection: undefined, joinNeeded: false })
      return true
    })
    const page = await mount(sync)
    await page.open()
    await page.press('Stay disconnected')
    await page.closed()
    expect(page.detail()).toBe('Not connected')
    expect(sync.confirmJoin).not.toHaveBeenCalled()
  })

  it('says so if another window added the history or disconnected first', async () => {
    const sync = fakeSync(asked)
    sync.declineJoin.mockImplementationOnce(async () => { sync.state.joinNeeded = false; return false })
    const page = await mount(sync)
    await page.open()
    await page.press('Stay disconnected')
    await vi.waitFor(() => expect(page.problem()).toContain('already added in another window'))
    expect(page.buttons()).toEqual(['Close', 'Sync now'])
    expect(document.activeElement).toBe(page.message())

    sync.state.joinNeeded = true
    await nextTick()
    sync.confirmJoin.mockImplementationOnce(async () => {
      Object.assign(sync.state, { connection: undefined, joinNeeded: false })
      return { kind: 'disconnected' }
    })
    await page.press('Add history')
    await vi.waitFor(() => expect(page.problem()).toContain('disconnected in another window'))
    expect(page.buttons()).toEqual(['Cancel', 'Continue'])
  })

  it('allows another answer after a local failure', async () => {
    const sync = fakeSync(asked)
    sync.confirmJoin.mockRejectedValueOnce(new Error('closed'))
    const page = await mount(sync)
    await page.open()
    const add = await page.press('Add history')
    await vi.waitFor(() => expect(page.problem()).toContain('Could not save your choice'))
    expect(add.getAttribute('aria-disabled')).toBe('false')
    expect(document.activeElement).toBe(add)
  })
})

describe('announcements', () => {
  it('announces a question or pause that arrives while focus stays on the message', async () => {
    const sync = fakeSync({ connection, exchanging: true })
    const page = await mount(sync)
    await page.open()
    page.dialog()!.querySelector<HTMLElement>('.sync-message')!.focus()
    const region = page.dialog()!.querySelector('div[role=status]')!
    expect(region.textContent).toBe('')
    Object.assign(sync.state, { exchanging: false, joinNeeded: true })
    await nextTick()
    expect(region.textContent).toContain('already has learning history')
    expect(document.activeElement).toBe(page.message())
    Object.assign(sync.state, { joinNeeded: false, paused: true })
    await nextTick()
    expect(region.textContent).toContain('Sync paused')
    expect(page.dialog()!.contains(region)).toBe(true)
  })

  it('never claims that data is in Drive before the question is answered', async () => {
    const page = await mount(fakeSync({ connection, paused: true }))
    expect(page.root.textContent).toContain('Sync can also keep a copy in your Google Drive.')
  })
})

describe('Sync now', () => {
  const connected = { connection, lastConfirmedAt: at, outcome: { kind: 'confirmed', at } as const }

  it('shows progress and the new time, keeping focus and accepting another request', async () => {
    const sync = fakeSync(connected)
    const page = await mount(sync)
    await page.open()
    const transfer = held<Awaited<ReturnType<SyncService['exchangeNow']>>>()
    sync.exchangeNow.mockImplementation(() => { sync.state.exchanging = true; return transfer.promise })
    const button = await page.press('Sync now')
    expect(page.status()).toBe('Connected to Google Drive. Syncing…')
    // The service decides whether a second request joins or repeats the exchange.
    button.click()
    expect(sync.exchangeNow).toHaveBeenCalledTimes(2)
    const later = '2027-01-02T09:05:00.000Z'
    Object.assign(sync.state, { exchanging: false, lastConfirmedAt: later, outcome: { kind: 'confirmed', at: later } })
    transfer.settle({ kind: 'confirmed', at: later })
    await nextTick()
    expect(page.status()).toMatch(/^Connected to Google Drive\. Last synced /)
    expect(page.status()).not.toContain(synced)
    expect(document.activeElement).toBe(button)
  })

  it('explains being offline until an exchange starts', async () => {
    const sync = fakeSync(connected)
    sync.exchangeNow.mockResolvedValueOnce({ kind: 'notReady' })
    const page = await mount(sync)
    await page.open()
    const button = await page.press('Sync now')
    await vi.waitFor(() => expect(page.status()).toContain('This device is offline. Your changes stay on this device.'))
    expect(page.status()).toContain(synced)
    expect(document.activeElement).toBe(button)
    sync.state.exchanging = true
    await nextTick()
    sync.state.exchanging = false
    await nextTick()
    expect(page.status()).toBe(`Connected to Google Drive. ${synced}`)
  })

  it('offers Reconnect instead if access was lost', async () => {
    const sync = fakeSync(connected)
    sync.exchangeNow.mockImplementationOnce(async () => { sync.state.paused = true; return { kind: 'notReady' } })
    const page = await mount(sync)
    await page.open()
    await page.press('Sync now')
    await vi.waitFor(() => expect(page.buttons()).toEqual(['Cancel', 'Reconnect']))
    expect(page.status()).toBe(synced)
    expect(document.activeElement).toBe(page.message())
  })

  it('says so if another window disconnected', async () => {
    const sync = fakeSync(connected)
    sync.exchangeNow.mockImplementationOnce(async () => {
      Object.assign(sync.state, { connection: undefined, lastConfirmedAt: undefined, outcome: { kind: 'disconnected' } })
      return { kind: 'disconnected' }
    })
    const page = await mount(sync)
    await page.open()
    await page.press('Sync now')
    await vi.waitFor(() => expect(page.problem()).toContain('disconnected in another window'))
    expect(page.buttons()).toEqual(['Cancel', 'Continue'])
  })

  const note = { id: 'n', schemaVersion: 1, targetText: 'maison', meaning: 'house', deckId: 'd', tags: [] }
  const edit = { id: 'e', schemaVersion: 1, type: 'noteEdited', timestamp: at, note } as unknown as Event
  const error = new ReplayError('secret', 'unknownType', 'secret')
  it.each<[string, SyncOutcome, string]>([
    ['no connection', { kind: 'unavailable' }, 'Check your connection'],
    ['an incomplete answer', { kind: 'incomplete' }, 'did not give a complete answer'],
    ['a refused copy', { kind: 'rejected' }, 'did not accept the copy'],
    ['full storage', { kind: 'storageFull' }, 'Free some space'],
    ['a lost response', { kind: 'unconfirmed' }, 'Could not confirm that Google Drive has everything'],
    ['another window', { kind: 'busy' }, 'Another window was already syncing'],
    ['a local failure', { kind: 'failed', error: new Error('secret') }, 'Reload the app'],
    ['no exclusion', { kind: 'exclusionUnavailable' }, 'unavailable in this browser'],
    ['a repair', { kind: 'repaired' }, 'merging could undo the repair'],
    ['conflicting settings', { kind: 'choices', basis: 'secret', conflicts: [] }, 'different choices for the same setting'],
    ['a missing copy', { kind: 'discoveryProblem', problem: { kind: 'missing', copyIds: ['secret'] } }, 'missing from Google Drive'],
    ['an unreadable copy', { kind: 'discoveryProblem', problem: { kind: 'unreadable', copyId: 'secret', error: new Error('secret') } }, 'cannot be read'],
    ['different notes', { kind: 'mergeProblem', copyIds: ['secret'], problem: { kind: 'events', problem: { kind: 'divergentNotes', notes: [{ noteId: 'secret', heads: [edit] }] } } }, 'different versions of the same note: “maison”'],
    ['damaged local history', { kind: 'mergeProblem', copyIds: ['secret'], problem: { kind: 'events', problem: { kind: 'source', source: 0, error } } }, 'The history on this device has a problem'],
    ['a damaged copy', { kind: 'mergeProblem', copyIds: ['secret'], problem: { kind: 'events', problem: { kind: 'source', source: 1, error } } }, 'in Google Drive has a problem'],
  ])('explains %s and keeps the last time', async (_, outcome, text) => {
    const page = await mount(fakeSync({ ...connected, outcome }))
    expect(page.detail()).toBe(`The latest sync did not finish. ${synced}`)
    await page.open()
    expect(page.status()).toContain(text)
    expect(page.status()).toContain(synced)
    expect(page.status()).not.toContain('secret')
    // Every failure says where the changes are and what happens next.
    expect(page.status()).toMatch(/stay (on this device|here)/)
    expect(page.status()).toMatch(/again|Everything else still works/)
    expect(page.status()).not.toContain('Nothing was')
    expect(page.buttons()).toEqual(['Close', 'Sync now'])
  })

  it('says when nothing has synced yet', async () => {
    const page = await mount(fakeSync({ connection }))
    expect(page.detail()).toBe('Not synced yet.')
    await page.open()
    expect(page.status()).toBe('Syncing has not finished. Your changes stay on this device. Not synced yet.')
  })
})

describe('paused', () => {
  const paused = { connection, paused: true }

  it('loads Google without opening it, and offers the original account after a different one', async () => {
    const sync = fakeSync(paused)
    const page = await mount(sync)
    expect(page.detail()).toBe('Sync paused. Reconnect to continue.')
    expect(sync.prepare).not.toHaveBeenCalled()
    await page.open()
    await vi.waitFor(() => expect(page.buttons()).toEqual(['Cancel', 'Reconnect']))
    expect(sync.prepare).toHaveBeenCalledTimes(1)
    expect(sync.connect).not.toHaveBeenCalled()

    sync.connect.mockResolvedValueOnce({ kind: 'cancelled' })
    const button = await page.press('Reconnect')
    expect(sync.connect).toHaveBeenLastCalledWith({ chooseAccount: false })
    await vi.waitFor(() => expect(page.problem()).toContain('cancelled'))
    expect(page.dialog()!.textContent).toContain('Sync paused')

    sync.connect.mockResolvedValueOnce({ kind: 'differentAccount' })
    button.click()
    await vi.waitFor(() => expect(page.problem()).toContain('different Google account'))
    expect(page.buttons()).toEqual(['Cancel', 'Choose another account'])
    expect(document.activeElement).toBe(button)

    sync.connect.mockImplementationOnce(async () => {
      Object.assign(sync.state, { paused: false, exchanging: true })
      return { kind: 'connected', connection }
    })
    button.click()
    expect(sync.connect).toHaveBeenLastCalledWith({ chooseAccount: true })
    await vi.waitFor(() => expect(page.status()).toBe('Connected to Google Drive. Syncing…'))
    expect(page.problem()).toBe('')
    await vi.waitFor(() => expect(document.activeElement).toBe(page.message()))
  })

  it('offers another attempt when Google cannot be reached', async () => {
    const sync = fakeSync(paused)
    sync.prepare.mockResolvedValueOnce(false)
    const page = await mount(sync)
    await page.open()
    await vi.waitFor(() => expect(page.problem()).toContain('could not be reached'))
    await page.press('Try again')
    await vi.waitFor(() => expect(page.buttons()).toEqual(['Cancel', 'Reconnect']))
    expect(page.problem()).toBe('')
    expect(sync.connect).not.toHaveBeenCalled()
  })

  it('checks access again each time the dialog opens', async () => {
    const sync = fakeSync({ connection })
    const page = await mount(sync)
    sync.refresh.mockImplementationOnce(async () => { sync.state.paused = true })
    await page.open()
    await vi.waitFor(() => expect(page.buttons()).toEqual(['Cancel', 'Reconnect']))
  })
})
