// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createApp, nextTick, shallowReactive } from 'vue'
import { createMemoryHistory, createRouter } from 'vue-router'
import App from '../src/App.vue'
import { createServices, type Services } from '../src/app/providers'
import { routes } from '../src/app/router'
import type { SyncQuestion, SyncService } from '../src/app/sync'
import SyncControls from '../src/app/SyncControls.vue'
import { ReplayError, type Event } from '../src/core/events'
import type { AuthoriseResult } from '../src/core/sync/access'
import type { NoteConflict } from '../src/core/sync'
import type { SyncOutcome } from '../src/core/sync/triggers'
import { createFsrsScheduler } from '../src/infra/scheduler/fsrs'
import { createMemoryStorage } from '../src/infra/storage/memory'
import { reportError } from '../src/shared/reportError'
import { makeDeck, makeNote } from './fixtures'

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
    resolve: vi.fn<SyncService['resolve']>(),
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
    ['a missing copy', { kind: 'discoveryProblem', problem: { kind: 'missing', copyIds: ['secret'] } }, 'missing from Google Drive'],
    ['an unreadable copy', { kind: 'discoveryProblem', problem: { kind: 'unreadable', copyId: 'secret', error: new Error('secret') } }, 'cannot be read'],
    ['an impossible combination', { kind: 'mergeProblem', copyIds: ['secret'], problem: { kind: 'events', problem: { kind: 'combined', sources: [1], error } } }, 'cannot be combined'],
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

describe('conflicts', () => {
  const phoneNote = makeNote({ targetText: 'maison', meaning: 'house', grammar: { gender: 'f', pos: 'noun' }, tags: ['home'] })
  const laptopNote = makeNote({ targetText: 'maison', meaning: 'home', context: 'à la maison' })
  const note: NoteConflict = {
    noteId: 'n', decks: [makeDeck()],
    versions: [{ note: laptopNote, changedAt: '2026-02-01T09:00:00.000Z', sources: [1] }, { note: phoneNote, changedAt: '2026-02-02T09:00:00.000Z', sources: [0] }],
  }
  const theme = { key: 'theme', options: [
    { id: 'dark-id', value: 'dark', reportedAt: '2026-02-01T09:00:00.000Z', timestamp: '2026-02-01T09:00:00.000Z' },
    { id: 'light-id', value: 'light', reportedAt: null, timestamp: '2026-02-01T09:00:00.000Z' },
  ] }
  const question: SyncQuestion = { kind: 'choices', basis: 'first', conflicts: [theme], notes: [note] }
  const asked = (changes: Partial<SyncQuestion> = {}) => {
    const shown = { ...question, ...changes }
    return fakeSync({ connection, lastConfirmedAt: at, question: shown, outcome: shown })
  }

  async function opened(sync: ReturnType<typeof fakeSync>) {
    const page = await mount(sync)
    await page.open()
    const field = (label: string) => [...page.dialog()!.querySelectorAll('label')].find(item => item.textContent!.trim().startsWith(label))!
      .querySelector<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>('input, textarea, select')!
    return {
      ...page, field,
      async type(label: string, text: string) {
        const input = field(label)
        input.value = text
        input.dispatchEvent(new Event(input.tagName === 'SELECT' ? 'change' : 'input'))
        await nextTick()
      },
      cancel: () => page.dialog()!.dispatchEvent(new Event('cancel', { cancelable: true })),
      versions: () => [...page.dialog()!.querySelectorAll<HTMLElement>('.version')],
      pick: async (id: string) => {
        page.dialog()!.querySelector<HTMLInputElement>(`input[value="${id}"]`)!.click()
        await nextTick()
      },
    }
  }
  afterEach(() => { vi.restoreAllMocks() })

  it('compares every version and starts from the one on this device', async () => {
    const page = await opened(asked())
    expect(page.buttons().filter(label => label === 'Sync now')).toEqual([])
    expect(page.status()).toBe('')
    const [laptop, phone] = page.versions()
    expect(laptop!.textContent).toContain('From another device')
    expect(phone!.textContent).toContain('On this device')
    const rows = (version: HTMLElement) => [...version.querySelectorAll('dt')].map(term => [term.textContent, term.nextElementSibling!.textContent!.trim()])
    expect(rows(laptop!)).toEqual([['Target text', 'maison'], ['Meaning', 'home'], ['Grammar', 'None'], ['Context', 'à la maison'], ['Note tags', 'None']])
    expect(rows(phone!)).toEqual([['Target text', 'maison'], ['Meaning', 'house'], ['Grammar', 'Part of speech: Noun, Gender: Feminine'], ['Context', 'None'], ['Note tags', 'home']])
    expect(page.field('Meaning').value).toBe('house')
    expect([...page.dialog()!.querySelectorAll<HTMLInputElement>('input[type=radio]')].map(input => input.checked)).toEqual([false, false])
    expect(page.dialog()!.textContent).toContain('light · Time unknown')
    expect([...page.dialog()!.querySelectorAll('select')]).toHaveLength(1)
  })

  it('requires every answer, moves to the first problem, then sends the combined note', async () => {
    const sync = asked()
    sync.resolve.mockImplementation(async () => {
      Object.assign(sync.state, { question: undefined, outcome: { kind: 'confirmed', at } })
      return { kind: 'confirmed', at }
    })
    const page = await opened(sync)
    await page.type('Meaning', ' ')
    await page.press('Save and sync')
    await vi.waitFor(() => expect((document.activeElement as HTMLInputElement).value).toBe('dark-id'))
    await page.pick('light-id')
    await page.press('Save and sync')
    await vi.waitFor(() => expect(document.activeElement).toBe(page.field('Meaning')))
    expect(page.dialog()!.textContent).toContain('Enter a meaning.')
    expect(sync.resolve).not.toHaveBeenCalled()

    await page.type('Meaning', 'house, home')
    await page.type('Context', 'à la maison')
    await page.press('Save and sync')
    expect(sync.resolve.mock.calls).toEqual([[{
      basis: 'first', optionIds: ['light-id'], notes: [{ ...phoneNote, meaning: 'house, home', context: 'à la maison' }],
    }]])
    await vi.waitFor(() => expect(page.buttons()).toEqual(['Close', 'Sync now']))
    expect(document.activeElement).toBe(page.message())
  })

  it('takes another version whole, and asks before replacing typed text', async () => {
    const sync = asked({ conflicts: [] })
    sync.resolve.mockResolvedValue({ kind: 'unavailable' })
    const page = await opened(sync)
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false)
    const use = page.versions()[0]!.querySelector('button')!
    await page.type('Meaning', 'typed')
    use.click()
    await nextTick()
    expect(page.field('Meaning').value).toBe('typed')
    confirm.mockReturnValue(true)
    use.click()
    await nextTick()
    expect(use.getAttribute('aria-pressed')).toBe('true')
    await page.press('Save and sync')
    expect(sync.resolve.mock.calls[0]![0].notes).toEqual([laptopNote])
  })

  it('reports contradictory grammar on the text', async () => {
    const page = await opened(asked({ conflicts: [] }))
    await page.type('Target text', 'maison (m.)')
    await page.press('Save and sync')
    await vi.waitFor(() => expect(document.activeElement).toBe(page.field('Target text')))
    expect(page.dialog()!.querySelector('.field-error')!.textContent!.trim()).not.toBe('')
  })

  it('offers the decks and grammar of the versions', async () => {
    const travel = makeDeck({ id: 'travel', name: 'Travel' })
    const moved = { ...note, decks: [travel, makeDeck()], versions: [{ ...note.versions[0]!, note: { ...laptopNote, deckId: 'travel' } }, note.versions[1]!] }
    const sync = asked({ conflicts: [], notes: [moved] })
    sync.resolve.mockResolvedValue({ kind: 'unavailable' })
    const page = await opened(sync)
    await page.type('Deck', 'travel')
    await page.type('Grammar', 'null')
    await page.press('Save and sync')
    expect(sync.resolve.mock.calls[0]![0].notes).toEqual([{ ...phoneNote, grammar: undefined, deckId: 'travel' }])
  })

  it('shows changed versions, keeping typed text and choices that still apply (example 47)', async () => {
    const sync = asked()
    const page = await opened(sync)
    await page.pick('dark-id')
    await page.type('Meaning', 'typed')
    sync.resolve.mockImplementationOnce(async () => {
      const later = { ...note, versions: [{ ...note.versions[0]!, note: { ...laptopNote, meaning: 'dwelling' } }, note.versions[1]!] }
      const next: SyncQuestion = { ...question, basis: 'second', notes: [later] }
      Object.assign(sync.state, { question: next, outcome: next })
      return next
    })
    await page.press('Save and sync')
    await vi.waitFor(() => expect(page.status()).toContain('Something changed while you were deciding.'))
    expect(document.activeElement).toBe(page.message())
    expect(page.versions()[0]!.textContent).toContain('dwelling')
    expect(page.field('Meaning').value).toBe('typed')
    sync.resolve.mockResolvedValueOnce({ kind: 'unavailable' })
    await page.press('Save and sync')
    expect(sync.resolve.mock.lastCall![0]).toMatchObject({ basis: 'second', optionIds: ['dark-id'], notes: [{ meaning: 'typed' }] })
  })

  it('keeps everything through being offline and reconnecting (example 48)', async () => {
    const sync = asked({ conflicts: [] })
    const page = await opened(sync)
    await page.type('Meaning', 'typed')
    sync.resolve.mockResolvedValueOnce({ kind: 'notReady' })
    await page.press('Save and sync')
    await vi.waitFor(() => expect(page.status()).toBe('This device is offline. Your choices here are not saved yet.'))
    expect(document.activeElement).toBe(page.message())

    sync.resolve.mockImplementationOnce(async () => { sync.state.paused = true; return { kind: 'notReady' } })
    await page.press('Save and sync')
    const form = page.dialog()!.querySelector('form')!
    await vi.waitFor(() => expect(form.hidden).toBe(true))
    await vi.waitFor(() => expect(document.activeElement).toBe(page.message()))
    sync.state.paused = false
    await nextTick()
    expect(form.hidden).toBe(false)
    expect(page.field('Meaning').value).toBe('typed')
  })

  it('asks before discarding an edited note, and keeps the question (example 49)', async () => {
    const sync = asked()
    const page = await opened(sync)
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false)
    await page.type('Meaning', 'typed')
    page.cancel()
    await vi.waitFor(() => expect(confirm).toHaveBeenCalledTimes(1))
    await nextTick()
    expect(page.field('Meaning').value).toBe('typed')
    confirm.mockReturnValue(true)
    page.cancel()
    await page.closed()
    expect(sync.resolve).not.toHaveBeenCalled()
    expect(page.detail()).toBe('Your devices disagree. Choose what to keep.')

    // Nothing typed, nothing to lose.
    confirm.mockClear()
    await page.open()
    await page.press('Cancel')
    await page.closed()
    expect(confirm).not.toHaveBeenCalled()
  })

  it('keeps a picked version when the same question is asked again, or another version changes', async () => {
    const sync = asked({ conflicts: [] })
    sync.resolve.mockResolvedValue({ kind: 'unavailable' })
    const page = await opened(sync)
    page.versions()[0]!.querySelector('button')!.click()
    await nextTick()
    // Returning to the app exchanges again and finds the same conflict.
    sync.state.question = { ...sync.state.question! }
    await nextTick()
    expect(page.field('Meaning').value).toBe('home')
    const changed = { ...note, versions: [note.versions[0]!, { ...note.versions[1]!, note: { ...phoneNote, meaning: 'building' } }] }
    sync.state.question = { ...sync.state.question!, basis: 'second', notes: [changed] }
    await nextTick()
    expect(page.field('Meaning').value).toBe('home')
    await page.press('Save and sync')
    expect(sync.resolve.mock.calls[0]![0].notes).toEqual([laptopNote])
  })

  it('shows the latest version here if nothing was picked or typed', async () => {
    const sync = asked({ conflicts: [] })
    const page = await opened(sync)
    const changed = { ...note, versions: [note.versions[0]!, { ...note.versions[1]!, note: { ...phoneNote, meaning: 'building' } }] }
    sync.state.question = { ...sync.state.question!, basis: 'second', notes: [changed] }
    await nextTick()
    expect(page.field('Meaning').value).toBe('building')
  })

  it('stays open while saving, and keeps the text if that fails', async () => {
    const sync = asked({ conflicts: [] })
    const transfer = held<Awaited<ReturnType<SyncService['resolve']>>>()
    sync.resolve.mockReturnValue(transfer.promise)
    const page = await opened(sync)
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false)
    await page.type('Meaning', 'typed')
    await page.press('Save and sync')
    page.cancel()
    await page.press('Cancel')
    await page.router.push('/data')
    expect(page.router.currentRoute.value.name).toBe('sync')
    expect(confirm).not.toHaveBeenCalled()
    Object.assign(sync.state, { outcome: { kind: 'unavailable' } })
    transfer.settle({ kind: 'unavailable' })
    await vi.waitFor(() => expect(page.status()).toContain('Google Drive could not be used.'))
    expect(page.field('Meaning').value).toBe('typed')
    page.cancel()
    await vi.waitFor(() => expect(confirm).toHaveBeenCalledTimes(1))
  })

  it('names a deleted deck but saves into a live one', async () => {
    const gone = { ...note, versions: [note.versions[0]!, { ...note.versions[1]!, note: { ...phoneNote, deckId: 'travel' } }] }
    const sync = asked({ conflicts: [], notes: [gone] })
    sync.resolve.mockResolvedValue({ kind: 'unavailable' })
    const page = await opened(sync)
    expect(page.versions()[1]!.textContent).toContain('Deleted deck')
    expect([...page.field('Deck').querySelectorAll('option')].map(option => option.value)).toEqual(['default'])
    await page.press('Save and sync')
    expect(sync.resolve.mock.calls[0]![0].notes).toEqual([phoneNote])
  })

  it('sends an unedited version exactly as it was stored', async () => {
    const imported = makeNote({ targetText: 'les Touaregs (m./f. pl.)', meaning: 'the Tuareg' })
    const sync = asked({ conflicts: [], notes: [{ ...note, versions: [note.versions[1]!, { ...note.versions[0]!, note: imported }] }] })
    sync.resolve.mockResolvedValue({ kind: 'unavailable' })
    const page = await opened(sync)
    page.versions()[1]!.querySelector('button')!.click()
    await nextTick()
    await page.press('Save and sync')
    expect(sync.resolve.mock.calls[0]![0].notes).toEqual([imported])
  })
  describe('with a deletion (example 51)', () => {
    const removed: NoteConflict = { ...note, versions: [note.versions[0]!], deletion: { changedAt: '2026-02-02T09:00:00.000Z', sources: [0] } }
    const checked = (page: Awaited<ReturnType<typeof opened>>) => page.dialog()!.querySelector<HTMLInputElement>('input[type=radio]:checked')?.value

    it('needs an explicit choice, then offers the note for editing', async () => {
      const sync = asked({ conflicts: [], notes: [removed] })
      sync.resolve.mockResolvedValue({ kind: 'unavailable' })
      const page = await opened(sync)
      expect(page.dialog()!.textContent).toMatch(/On this device\s*· Deleted/)
      expect(checked(page)).toBeUndefined()
      expect(page.dialog()!.querySelector('textarea')).toBeNull()
      expect(page.versions()[0]!.querySelector('button')!.getAttribute('aria-pressed')).toBe('false')
      await page.press('Save and sync')
      await vi.waitFor(() => expect((document.activeElement as HTMLInputElement).value).toBe('keep'))
      expect(page.dialog()!.textContent).toContain('Choose whether to keep this note.')
      expect(sync.resolve).not.toHaveBeenCalled()

      await page.pick('keep')
      await page.type('Meaning', 'home, house')
      await page.press('Save and sync')
      expect(sync.resolve.mock.calls[0]![0].notes).toEqual([{ ...laptopNote, meaning: 'home, house' }])
    })

    it('asks afresh when a deletion first appears or returns, whatever was picked before', async () => {
      const sync = asked({ conflicts: [], notes: [note] })
      const page = await opened(sync)
      const ask = async (basis: string, notes: NoteConflict[]) => {
        sync.state.question = { ...sync.state.question!, basis, notes }
        await nextTick()
      }
      page.versions()[0]!.querySelector('button')!.click()
      await nextTick()
      await ask('second', [removed])
      expect(checked(page)).toBeUndefined()
      const other = { ...note, noteId: 'other' }
      await page.pick('delete')
      await ask('third', [other])
      await ask('fourth', [other, removed])
      expect(checked(page)).toBeUndefined()
    })

    it('moves focus to the explanation if the field in use disappears, and otherwise leaves it', async () => {
      const sync = asked({ conflicts: [], notes: [note] })
      const page = await opened(sync)
      page.field('Meaning').focus()
      const edited = { ...note, versions: [note.versions[0]!, { ...note.versions[1]!, note: { ...phoneNote, meaning: 'building' } }] }
      sync.state.question = { ...sync.state.question!, basis: 'second', notes: [edited] }
      await nextTick()
      await nextTick()
      expect(document.activeElement).toBe(page.field('Meaning'))
      sync.state.question = { ...sync.state.question!, basis: 'third', notes: [removed] }
      await vi.waitFor(() => expect(document.activeElement).toBe(page.message()))
      expect(page.status()).toContain('Something changed while you were deciding.')
    })

    it('needs a choice whatever the note ID', async () => {
      const sync = asked({ conflicts: [], notes: [{ ...removed, noteId: 'constructor' }] })
      const page = await opened(sync)
      await page.press('Save and sync')
      await vi.waitFor(() => expect((document.activeElement as HTMLInputElement).value).toBe('keep'))
      expect(sync.resolve).not.toHaveBeenCalled()
    })

    it('sends the deletion, without checking hidden text', async () => {
      const sync = asked({ conflicts: [], notes: [removed] })
      sync.resolve.mockResolvedValue({ kind: 'unavailable' })
      const page = await opened(sync)
      await page.pick('keep')
      await page.type('Meaning', ' ')
      await page.pick('delete')
      expect(page.dialog()!.querySelector('textarea')).toBeNull()
      await page.press('Save and sync')
      expect(sync.resolve.mock.calls[0]![0]).toEqual({ basis: 'first', optionIds: [], notes: [null] })
    })

    it('keeps the note when a version is picked, and the choice while it still applies', async () => {
      const sync = asked({ conflicts: [], notes: [removed] })
      const page = await opened(sync)
      page.versions()[0]!.querySelector('button')!.click()
      await nextTick()
      expect(checked(page)).toBe('keep')
      expect(page.versions()[0]!.querySelector('button')!.getAttribute('aria-pressed')).toBe('true')
      await page.pick('delete')
      sync.state.question = { ...sync.state.question!, basis: 'second', notes: [{ ...removed, versions: note.versions }] }
      await nextTick()
      expect(checked(page)).toBe('delete')
      sync.state.question = { ...sync.state.question!, basis: 'third', notes: [note] }
      await nextTick()
      expect(page.field('Meaning').value).toBe('house')
      sync.state.question = { ...sync.state.question!, basis: 'fourth', notes: [removed] }
      await nextTick()
      expect(checked(page)).toBeUndefined()
    })
  })
})
