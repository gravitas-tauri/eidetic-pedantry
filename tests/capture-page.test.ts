// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest'
import { createApp, h, nextTick, shallowRef } from 'vue'
import { RouterView } from 'vue-router'
import { router } from '../src/app/router'
import { servicesKey } from '../src/app/providers'
import { createFsrsScheduler } from '../src/infra/scheduler/fsrs'
import { createMemoryStorage } from '../src/infra/storage/memory'

let cleanup: (() => void) | undefined
const routeView = { render: () => h(RouterView) }
afterEach(() => cleanup?.())

it('saves through the page, retains failed entries, and reuses the deck language', async () => {
  await router.push('/')
  const scheduler = createFsrsScheduler()
  const storage = createMemoryStorage(scheduler)
  let id = 0
  const services = { scheduler, storage, clock: { now: () => '2026-01-01T12:00:00.000Z' }, ids: { generate: () => `id-${++id}` } }
  const container = document.createElement('div')
  document.body.append(container)
  const app = createApp(routeView).use(router)
  app.provide(servicesKey, shallowRef(services))
  app.mount(container)
  cleanup = () => { app.unmount(); container.remove() }
  await vi.waitFor(() => expect(container.querySelector('form')).not.toBeNull())
  await vi.waitFor(() => expect(container.textContent).toContain('0 cards due'))
  const select = container.querySelector('select')!
  select.value = 'fr'
  select.dispatchEvent(new Event('change', { bubbles: true }))
  const [front, back] = container.querySelectorAll('textarea')
  front!.value = 'bonjour'; front!.dispatchEvent(new Event('input', { bubbles: true }))
  back!.value = 'hello'; back!.dispatchEvent(new Event('input', { bubbles: true }))
  await nextTick()
  const failure = new Error('disk full')
  const report = vi.spyOn(console, 'error').mockImplementation(() => {})
  const append = vi.spyOn(storage, 'appendEvents').mockRejectedValueOnce(failure)
  container.querySelector('form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
  await vi.waitFor(() => expect(container.querySelector('[role="alert"]')?.textContent).toContain('Could not save'))
  expect(report).toHaveBeenCalledWith('[Save note]', failure)
  expect(front!.value).toBe('bonjour')
  expect(await storage.readEvents()).toHaveLength(0)
  container.querySelector('form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
  await vi.waitFor(() => expect(container.textContent).toContain('Saved.'))
  await vi.waitFor(() => expect(container.textContent).toContain('1 new card'))
  expect(container.textContent).toContain('0 cards due now')
  expect(await storage.readNotes()).toHaveLength(1)
  expect(await storage.readCards()).toHaveLength(1)
  expect(container.textContent).toContain('Language: French')
  expect(front!.value).toBe('')
  expect(append).toHaveBeenCalledTimes(2)
  report.mockRestore()
})

it('reports default deck loading failures without exposing the error in the UI', async () => {
  await router.push('/')
  const scheduler = createFsrsScheduler()
  const storage = createMemoryStorage(scheduler)
  const failure = new Error('storage detail')
  vi.spyOn(storage, 'readEvents').mockRejectedValue(failure)
  const report = vi.spyOn(console, 'error').mockImplementation(() => {})
  const services = { scheduler, storage, clock: { now: () => '2026-01-01T12:00:00.000Z' }, ids: { generate: () => 'id' } }
  const container = document.createElement('div')
  document.body.append(container)
  const app = createApp(routeView).use(router)
  app.provide(servicesKey, shallowRef(services))
  app.mount(container)
  cleanup = () => { app.unmount(); container.remove() }
  await vi.waitFor(() => expect(container.textContent).toContain('Could not load your default deck'))
  expect(report).toHaveBeenCalledWith('[Load default deck]', failure)
  expect(container.textContent).not.toContain('storage detail')
  report.mockRestore()
})