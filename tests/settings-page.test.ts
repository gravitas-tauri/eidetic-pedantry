// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest'
import { createApp, h, nextTick, shallowRef } from 'vue'
import { createMemoryHistory, createRouter, RouterView } from 'vue-router'
import { defaultPreferences } from '../src/core/preferences'
import { routes } from '../src/app/router'
import { servicesKey } from '../src/app/providers'
import { createMemoryStorage } from '../src/infra/storage/memory'
import { createFsrsScheduler } from '../src/infra/scheduler/fsrs'

vi.mock('../src/shared/reportError', () => ({ reportError: vi.fn() }))
let cleanup: () => void
afterEach(() => { cleanup(); delete document.documentElement.dataset.theme })

async function mount(storage = createMemoryStorage(createFsrsScheduler())) {
  const router = createRouter({ history: createMemoryHistory(), routes: [
    ...routes, { path: '/away', component: { render: () => null } },
  ] })
  await router.push('/data')
  const root = document.createElement('div')
  document.body.append(root)
  const app = createApp({ render: () => h(RouterView) }).use(router)
  app.provide(servicesKey, shallowRef({ storage, scheduler: createFsrsScheduler(), clock: { now: () => '2026-01-01T00:00:00.000Z' }, ids: { generate: () => 'unused' } }))
  app.mount(root)
  cleanup = () => { app.unmount(); root.remove() }
  await nextTick()
  await nextTick()
  async function open(name: 'theme' | 'session-defaults') {
    await router.push({ name })
    await nextTick()
    return root.querySelector<HTMLFormElement>('dialog form')!
  }
  return { root, storage, router, open }
}

const submit = (root: HTMLElement) => root.querySelector<HTMLButtonElement>('button[type=submit]')!
function choose(form: HTMLElement, value: string) {
  const theme = form.querySelector('select')!
  theme.value = value
  theme.dispatchEvent(new Event('change'))
}

it('keeps the preview on failure and saves once on retry', async () => {
  const { root, storage, open, router } = await mount()
  expect(root.querySelector('form')).toBeNull()
  const form = await open('theme')
  expect(form.querySelector('input')).toBeNull()
  const save = submit(form)
  expect(save.getAttribute('aria-disabled')).toBe('true')
  save.click()
  expect(await storage.readSettings()).toEqual({})
  choose(form, 'dark')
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
  await router.push('/data')
  await vi.waitFor(() => expect(root.querySelector('[data-dialog=theme]')?.textContent).toContain('Dark'))
})

it('retries reads, warns about invalid choices and refuses a stale draft', async () => {
  const storage = createMemoryStorage(createFsrsScheduler())
  await storage.writeSettings({ preferences: false })
  vi.spyOn(storage, 'readSettings').mockRejectedValueOnce(new Error())
  const { root, open } = await mount(storage)
  expect(root.textContent).toContain('Could not load')
  root.querySelector('button')!.click()
  await vi.waitFor(() => expect(root.querySelector('[data-dialog=theme]')).toBeTruthy())
  const form = await open('theme')
  expect(form.textContent).toContain('invalid')
  expect(await storage.readSettings()).toEqual({ preferences: false })
  await storage.writeSettings({ preferences: null })
  submit(form).click()
  await vi.waitFor(() => expect(root.textContent).toContain('another window'))
  expect(await storage.readSettings()).toEqual({ preferences: null })
  const reload = form.querySelector<HTMLButtonElement>('[role=alert] button')!
  expect(document.activeElement).toBe(reload)
  reload.click()
  await vi.waitFor(() => expect(root.querySelector('dialog select')).not.toBeNull())
  expect(root.textContent).not.toContain('another window')
})

it('rolls back a preview when leaving, including a direct change to a data dialog', async () => {
  const { root, open, storage, router } = await mount()
  const first = await open('theme')
  choose(first, 'dark')
  submit(first).click()
  await vi.waitFor(() => expect(router.currentRoute.value.name).toBe('data'))
  expect(root.querySelector('form')).toBeNull()
  const second = await open('theme')
  choose(second, 'light')
  await nextTick()
  expect(document.documentElement.dataset.theme).toBe('light')
  await router.push('/data/purge')
  expect(root.querySelector('form')).toBeNull()
  expect(document.documentElement.dataset.theme).toBe('dark')
  expect(await storage.readSettings()).toMatchObject({ preferences: { theme: 'dark' } })
})

it.each(['success', 'failure', 'conflict'])('guards navigation and unload only during a save ending in %s', async outcome => {
  const { root, storage, router, open } = await mount()
  const form = await open('session-defaults')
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
  submit(form).click()
  root.querySelector('dialog')!.dispatchEvent(new Event('cancel'))
  expect(unloadAllowed()).toBe(false)
  await router.push('/away')
  expect(router.currentRoute.value.path).toBe('/data/session-defaults')
  finish()
  await vi.waitFor(() => expect(root.textContent).not.toContain('Saving…'))
  expect(unloadAllowed()).toBe(true)
  await router.push('/away')
  expect(router.currentRoute.value.path).toBe('/away')
})

it('shares session limits with Study and rejects an invalid minimum', async () => {
  const { root, storage, router, open } = await mount()
  const form = await open('session-defaults')
  expect(root.textContent).not.toContain('strictness')
  expect(root.querySelectorAll('input,select')).toHaveLength(2)
  const size = root.querySelector<HTMLInputElement>('#session-size')!
  const minimum = root.querySelector<HTMLInputElement>('#minimum-new')!
  expect([size.value, minimum.value]).toEqual(['10', '5'])
  size.value = '3'
  size.dispatchEvent(new Event('input'))
  submit(form).click()
  expect(document.activeElement).toBe(minimum)
  expect(await storage.readSettings()).toEqual({})
  minimum.value = '0'
  minimum.dispatchEvent(new Event('input'))
  submit(form).click()
  await vi.waitFor(() => expect(root.textContent).toContain('Settings saved.'))
  expect(await storage.readSettings()).toEqual({ studySession: { size: 3, minimumNew: 0 } })
  await router.push('/away')
  await router.push('/data')
  await open('session-defaults')
  await vi.waitFor(() => expect(root.querySelector<HTMLInputElement>('#session-size')?.value).toBe('3'))
})

it.each([true, false])('protects concurrent Study changes when editing limits is %s', async edited => {
  const { root, storage, open } = await mount()
  const form = await open(edited ? 'session-defaults' : 'theme')
  const studySession = { size: 20, minimumNew: 1 }
  await storage.writeSettings({ studySession })
  if (edited) {
    const size = root.querySelector<HTMLInputElement>('#session-size')!
    size.value = '12'
    size.dispatchEvent(new Event('input'))
  } else choose(form, 'dark')
  submit(form).click()
  await vi.waitFor(() => expect(root.textContent).toContain(edited ? 'another window' : 'Settings saved.'))
  const settings = await storage.readSettings()
  expect(settings.studySession).toEqual(studySession)
  if (edited) expect(settings.preferences).toBeUndefined()
  else {
    expect(settings.preferences).toMatchObject({ theme: 'dark' })
    expect(root.querySelector('[data-dialog=session-defaults]')?.textContent).toContain('20 cards · Minimum new 1')
    const limits = await open('session-defaults')
    expect(limits.querySelector<HTMLInputElement>('#session-size')?.value).toBe('20')
    expect(limits.querySelector<HTMLInputElement>('#minimum-new')?.value).toBe('1')
  }
})

it('applies a concurrent theme change after saving session limits', async () => {
  const { root, storage, open } = await mount()
  const form = await open('session-defaults')
  await storage.writeSettings({ preferences: { ...defaultPreferences(), theme: 'dark' } })
  const size = form.querySelector('input')!
  size.value = '12'
  size.dispatchEvent(new Event('input'))
  submit(form).click()
  await vi.waitFor(() => expect(root.textContent).toContain('Settings saved.'))
  expect(document.documentElement.dataset.theme).toBe('dark')
  expect(root.querySelector('[data-dialog=theme]')?.textContent).toContain('Dark')
  expect((await open('theme')).querySelector('select')?.value).toBe('dark')
})

it('retries only the read when refreshing a committed preference fails', async () => {
  const { root, storage, open } = await mount()
  const form = await open('theme')
  choose(form, 'dark')
  const write = vi.spyOn(storage, 'updateSetting')
  vi.spyOn(storage, 'readSettings').mockRejectedValueOnce(new Error('Read failed'))
  submit(form).click()
  await vi.waitFor(() => expect(root.textContent).toContain('Settings saved.'))
  expect(root.textContent).toContain('Could not refresh settings')
  expect(root.textContent).not.toContain('Could not save')
  expect(root.querySelector('[data-dialog=theme]')).toBeNull()
  expect(await storage.readSettings()).toMatchObject({ preferences: { theme: 'dark' } })
  root.querySelector<HTMLButtonElement>('[role=alert] button')!.click()
  await vi.waitFor(() => expect(root.querySelector('[data-dialog=theme]')?.textContent).toContain('Dark'))
  expect(write).toHaveBeenCalledOnce()
})
