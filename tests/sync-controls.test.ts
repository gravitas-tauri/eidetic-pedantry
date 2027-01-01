// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createApp, nextTick, shallowReactive } from 'vue'
import { createMemoryHistory, createRouter } from 'vue-router'
import App from '../src/App.vue'
import { createServices, type Services } from '../src/app/providers'
import { routes } from '../src/app/router'
import type { SyncService } from '../src/app/sync'
import SyncControls from '../src/app/SyncControls.vue'
import type { AuthoriseResult } from '../src/core/sync/access'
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
    exchangeNow: vi.fn(), sessionStarted: vi.fn(), sessionEnded: vi.fn(), stop: vi.fn(),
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
    expect(page.buttons()).toEqual(['Close'])
    expect(document.activeElement).toBe(page.message())
    Object.assign(sync.state, { exchanging: false, outcome: { kind: 'confirmed', at: '' } })
    await nextTick()
    expect(page.status()).toBe('Connected to Google Drive.')
    await page.press('Close')
    await page.closed()
    expect(page.detail()).toBe('Connected to Google Drive')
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
    await vi.waitFor(() => expect(page.status()).toContain('Syncing has not finished'))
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
    expect(page.buttons()).toEqual(['Close'])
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
