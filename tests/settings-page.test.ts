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
    { path: '/import', name: 'note-import', component: { render: () => null } },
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
  await vi.waitFor(() => expect(root.querySelector('select')?.value).toBe('dark'))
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
  const theme = root.querySelector('select')!
  const save = root.querySelector('button')!
  expect(save.getAttribute('aria-disabled')).toBe('true')
  save.click()
  expect(await storage.readSettings()).toEqual({})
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
  const size = root.querySelector('input')!
  size.value = '12'
  size.dispatchEvent(new Event('input'))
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

it('shares session limits with Study and rejects an invalid minimum', async () => {
  const { root, storage, router } = await mount()
  expect(root.textContent).not.toContain('strictness')
  expect(root.querySelectorAll('input,select')).toHaveLength(3)
  const size = root.querySelector<HTMLInputElement>('#session-size')!
  const minimum = root.querySelector<HTMLInputElement>('#minimum-new')!
  expect([size.value, minimum.value]).toEqual(['10', '5'])
  size.value = '3'
  size.dispatchEvent(new Event('input'))
  root.querySelector('button')!.click()
  expect(document.activeElement).toBe(minimum)
  expect(await storage.readSettings()).toEqual({})
  minimum.value = '0'
  minimum.dispatchEvent(new Event('input'))
  root.querySelector('button')!.click()
  await vi.waitFor(() => expect(root.textContent).toContain('Settings saved.'))
  expect(await storage.readSettings()).toMatchObject({ studySession: { size: 3, minimumNew: 0 } })
  await router.push('/away')
  await router.push('/')
  await vi.waitFor(() => expect(root.querySelector<HTMLInputElement>('#session-size')?.value).toBe('3'))
})

it.each([true, false])('protects concurrent Study changes when editing limits is %s', async edited => {
  const { root, storage } = await mount()
  const studySession = { size: 20, minimumNew: 1 }
  await storage.writeSettings({ studySession })
  if (edited) {
    const size = root.querySelector<HTMLInputElement>('#session-size')!
    size.value = '12'
    size.dispatchEvent(new Event('input'))
  }
  const theme = root.querySelector('select')!
  theme.value = 'dark'
  theme.dispatchEvent(new Event('change'))
  root.querySelector('button')!.click()
  await vi.waitFor(() => expect(root.textContent).toContain(edited ? 'another window' : 'Settings saved.'))
  const settings = await storage.readSettings()
  expect(settings.studySession).toEqual(studySession)
  if (edited) expect(settings.preferences).toBeUndefined()
  else expect(settings.preferences).toMatchObject({ theme: 'dark' })
})
