// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest'
import { createApp, h, nextTick, shallowRef } from 'vue'
import { createMemoryHistory, createRouter, RouterView } from 'vue-router'
import SettingsPage from '../src/app/SettingsPage.vue'
import { servicesKey } from '../src/app/providers'
import { createMemoryStorage } from '../src/infra/storage/memory'
import { createFsrsScheduler } from '../src/infra/scheduler/fsrs'

vi.mock('../src/shared/reportError', () => ({ reportError: vi.fn() }))
let cleanup: () => void
afterEach(() => { cleanup(); delete document.documentElement.dataset.theme })

async function mount(storage = createMemoryStorage(createFsrsScheduler())) {
  const router = createRouter({ history: createMemoryHistory(), routes: [
    { path: '/', component: SettingsPage },
    { path: '/away', component: { render: () => null } },
  ] })
  await router.push('/')
  const root = document.createElement('div')
  document.body.append(root)
  const app = createApp({ render: () => h(RouterView) }).use(router)
  app.provide(servicesKey, shallowRef({ storage, scheduler: createFsrsScheduler(), clock: { now: () => '2026-01-01T00:00:00.000Z' }, ids: { generate: () => 'unused' } }))
  app.mount(root)
  cleanup = () => { app.unmount(); root.remove() }
  await nextTick()
  await nextTick()
  return { root, storage, router }
}

it('keeps the draft on failure, previews the theme and restores choices', async () => {
  const { root, storage, router } = await mount()
  const selects = root.querySelectorAll('select')
  for (const select of selects) {
    select.selectedIndex = 1
    select.dispatchEvent(new Event('change'))
  }
  root.querySelector<HTMLInputElement>('[value=production]')!.click()
  const save = root.querySelector('button')!
  vi.spyOn(storage, 'updateSetting').mockRejectedValueOnce(new Error())
  save.click()
  await vi.waitFor(() => expect(root.textContent).toContain('Could not save'))
  expect(document.documentElement.dataset.theme).toBe('dark')
  expect(await storage.readSettings()).toEqual({})
  save.click()
  save.click()
  await vi.waitFor(() => expect(root.textContent).toContain('Settings saved.'))
  expect(storage.updateSetting).toHaveBeenCalledTimes(2)
  expect(document.documentElement.dataset.theme).toBe('dark')
  await router.push('/away')
  await router.push('/')
  await nextTick()
  await vi.waitFor(() => expect(root.querySelector('select')?.value).toBe('strict'))
  expect(root.querySelector<HTMLInputElement>('[value=production]')?.checked).toBe(false)
})

it.each(['type', 'language'])('focuses an empty %s group and leaves without saving', async name => {
  const { root, storage, router } = await mount()
  const inputs = root.querySelectorAll<HTMLInputElement>('[name=' + name + ']')
  for (const input of inputs) { input.click(); await nextTick() }
  root.querySelector('button')!.click()
  expect(document.activeElement).toBe(inputs[0])
  await router.push('/away')
  expect(await storage.readSettings()).toEqual({})
})

it('retries reads, warns about invalid choices and refuses a stale draft', async () => {
  const storage = createMemoryStorage(createFsrsScheduler())
  await storage.writeSettings({ preferences: false })
  vi.spyOn(storage, 'readSettings').mockRejectedValueOnce(new Error())
  const { root } = await mount(storage)
  expect(root.textContent).toContain('Could not load')
  root.querySelector('button')!.click()
  await vi.waitFor(() => expect(root.textContent).toContain('invalid'))
  expect(await storage.readSettings()).toEqual({ preferences: false })
  await storage.writeSettings({ preferences: null })
  root.querySelector('button')!.click()
  await vi.waitFor(() => expect(root.textContent).toContain('another window'))
  expect(await storage.readSettings()).toEqual({ preferences: null })
})


it('accepts one selection immediately after saving and rolls back an unsaved preview', async () => {
  const { root, storage, router } = await mount()
  const theme = root.querySelectorAll('select')[1]!
  const save = root.querySelector('button')!
  save.click()
  await vi.waitFor(() => expect(root.textContent).toContain('Settings saved.'))
  for (const choice of ['dark', 'light']) {
    theme.value = choice
    theme.dispatchEvent(new Event('input', { bubbles: true }))
    // The browser can flush Vue's pending render before dispatching change.
    await nextTick()
    theme.dispatchEvent(new Event('change', { bubbles: true }))
    await nextTick()
    expect(theme.value).toBe(choice)
    expect(document.documentElement.dataset.theme).toBe(choice)
    expect(root.textContent).not.toContain('Settings saved.')
    if (choice === 'dark') {
      save.click()
      await vi.waitFor(() => expect(root.textContent).toContain('Settings saved.'))
    }
  }
  await router.push('/away')
  expect(document.documentElement.dataset.theme).toBe('dark')
  expect(await storage.readSettings()).toMatchObject({ preferences: { theme: 'dark' } })
})

it.each(['success', 'failure', 'conflict'])('guards navigation and unload only during a save ending in %s', async outcome => {
  const { root, storage, router } = await mount()
  const unloadAllowed = () => window.dispatchEvent(new Event('beforeunload', { cancelable: true }))
  let finish!: () => void
  const pending = new Promise<void>(resolve => { finish = resolve })
  vi.spyOn(storage, 'updateSetting').mockImplementationOnce(async () => {
    await pending
    if (outcome === 'failure') throw new Error('Write failed')
    return outcome === 'success'
  })
  root.querySelector<HTMLInputElement>('input')!.click()
  expect(unloadAllowed()).toBe(true)
  root.querySelector('button')!.click()
  expect(unloadAllowed()).toBe(false)
  await router.push('/away')
  expect(router.currentRoute.value.path).toBe('/')
  finish()
  await vi.waitFor(() => expect(root.textContent).not.toContain('Saving…'))
  expect(unloadAllowed()).toBe(true)
  await router.push('/away')
  expect(router.currentRoute.value.path).toBe('/away')
})

it('preserves an existing study filter and lets the learner enable individual grammar types', async () => {
  const storage = createMemoryStorage(createFsrsScheduler())
  await storage.writeSettings({ preferences: {
    activeLanguages: ['fr'], enabledCardTypes: ['recognition'], theme: 'light', strictness: 'strict',
  } })
  const { root } = await mount(storage)
  const types = [...root.querySelectorAll<HTMLInputElement>('[name=type]')]
  expect(types.map(input => input.value)).toEqual(['recognition', 'production', 'article', 'plural', 'declension', 'agreement', 'conjugation'])
  expect(types.filter(input => input.checked).map(input => input.value)).toEqual(['recognition'])
  types.find(input => input.value === 'conjugation')!.click()
  await nextTick()
  root.querySelector('button')!.click()
  await vi.waitFor(() => expect(root.textContent).toContain('Settings saved.'))
  expect(await storage.readSettings()).toMatchObject({ preferences: { enabledCardTypes: ['recognition', 'conjugation'] } })
})
