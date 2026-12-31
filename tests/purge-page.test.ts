// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest'
import { createApp, defineComponent, h, nextTick } from 'vue'
import { createMemoryHistory, createRouter } from 'vue-router'
import App from '../src/App.vue'
import { createServices } from '../src/app/providers'
import { purgeIndexedDbStorage } from '../src/infra/storage/indexeddb'
import type { Services } from '../src/app/providers'
import { stubRoutes } from './app-routes'

vi.mock('../src/app/providers', async (original) => ({
  ...await original<typeof import('../src/app/providers')>(),
  createServices: vi.fn(),
}))
vi.mock('../src/infra/storage/indexeddb', () => ({ purgeIndexedDbStorage: vi.fn() }))
vi.mock('../src/shared/reportError', () => ({ reportError: vi.fn() }))

let cleanup = () => {}
afterEach(() => { cleanup(); vi.resetAllMocks() })
const flush = async () => { for (let i = 0; i < 6; i++) { await Promise.resolve(); await nextTick() } }

async function mount(startup: Promise<Services>) {
  vi.mocked(createServices).mockReturnValueOnce(startup)
  const page = defineComponent(() => () => h('p', 'Home'))
  const router = createRouter({ history: createMemoryHistory(), routes: stubRoutes(page) })
  await router.push('/data/purge')
  await router.isReady()
  const element = document.createElement('div')
  document.body.append(element)
  const app = createApp(App).use(router)
  app.mount(element)
  cleanup = () => { app.unmount(); element.remove() }
  await flush()
  return { element, router }
}

function button(element: HTMLElement, label: string) {
  const result = Array.from(element.querySelectorAll<HTMLButtonElement>('dialog button')).find(item => item.textContent?.trim() === label)
  if (!result) throw new Error(`Missing button: ${label}`)
  return result
}

it('allows recovery from startup failure without requiring a backup', async () => {
  const { element } = await mount(Promise.reject(new Error('unavailable')))
  expect(purgeIndexedDbStorage).not.toHaveBeenCalled()
  expect(element.querySelector('dialog[open]')).toBeTruthy()
  expect(element.querySelector('.purge-backup')).toBeNull()
  expect(element.textContent).toContain('Local storage must open before a backup can be made.')
})

it('opens backup without deleting or confirming purge', async () => {
  const { element, router } = await mount(Promise.resolve({ storage: { readSettings: async () => ({}) } } as unknown as Services))
  button(element, 'Back up data').click()
  await vi.waitFor(() => expect(router.currentRoute.value.name).toBe('backup'))
  expect(purgeIndexedDbStorage).not.toHaveBeenCalled()
})

it('keeps blocked deletion pending, ignores repeats and focuses completion', async () => {
  const closeStorage = vi.fn()
  const { element, router } = await mount(Promise.resolve({ closeStorage, storage: { readSettings: async () => ({}) } } as unknown as Services))
  let finish!: () => void
  vi.mocked(purgeIndexedDbStorage).mockImplementation(onBlocked => {
    onBlocked()
    return new Promise<void>(resolve => { finish = resolve })
  })
  vi.mocked(createServices).mockResolvedValue({ storage: { readSettings: async () => ({}) } } as unknown as Services)
  const confirm = button(element, 'Purge local data')
  confirm.click()
  confirm.click()
  await flush()
  expect(closeStorage).toHaveBeenCalledOnce()
  expect(purgeIndexedDbStorage).toHaveBeenCalledOnce()
  expect(element.textContent).toContain('Removal is still pending')
  expect(element.querySelector('nav[aria-label="Main"]')).toBeNull()
  element.querySelector('dialog')!.dispatchEvent(new Event('cancel'))
  await router.push('/')
  expect(router.currentRoute.value.name).toBe('purge')
  finish()
  await flush()
  expect(element.textContent).toContain('Local data removed from this device.')
  expect(document.activeElement?.textContent).toContain('Local data removed')
  const actions = element.querySelector('nav[aria-label="After removing local data"]')!
  expect(actions.classList.contains('form-actions')).toBe(true)
  const links = actions.querySelectorAll<HTMLAnchorElement>(':scope > a')
  for (const link of links) expect(link.classList.contains('button')).toBe(true)
  expect(Array.from(links, link => [link.textContent, link.getAttribute('href')])).toEqual([
    ['Study', router.resolve({ name: 'study' }).href],
    ['Import notes', router.resolve({ name: 'note-import' }).href],
    ['Restore backup', router.resolve({ name: 'restore' }).href],
  ])
})

it('requires a new confirmation after deletion fails', async () => {
  const { element } = await mount(Promise.resolve({ storage: { readSettings: async () => ({}) } } as unknown as Services))
  vi.mocked(purgeIndexedDbStorage).mockRejectedValue(new Error('delete failed'))
  vi.mocked(createServices).mockResolvedValue({ storage: { readSettings: async () => ({}) } } as unknown as Services)
  button(element, 'Purge local data').click()
  await flush()
  expect(element.textContent).toContain('Nothing was removed')
  button(element, 'Try again').click()
  await nextTick()
  expect(purgeIndexedDbStorage).toHaveBeenCalledOnce()
  expect(button(element, 'Purge local data')).toBeTruthy()
})

it('distinguishes a reopening failure from a deletion failure', async () => {
  const { element } = await mount(Promise.resolve({ storage: { readSettings: async () => ({}) } } as unknown as Services))
  let finish!: () => void
  vi.mocked(purgeIndexedDbStorage).mockImplementation(() => new Promise<void>(resolve => { finish = resolve }))
  vi.mocked(createServices).mockRejectedValue(new Error('reopen failed'))
  button(element, 'Purge local data').click()
  await flush()
  expect(document.activeElement?.textContent).toContain('Removing local data')
  finish()
  await flush()
  expect(element.textContent).toContain('Local data was removed, but storage could not be opened')
  expect(element.textContent).not.toContain('Nothing was removed')
  expect(document.activeElement).toBe(element.querySelector('[role="alert"] p'))
})
