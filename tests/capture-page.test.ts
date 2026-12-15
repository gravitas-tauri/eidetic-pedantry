// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest'
import { createApp, nextTick, shallowRef } from 'vue'
import HomePage from '../src/app/HomePage.vue'
import { servicesKey } from '../src/app/providers'
import { createFsrsScheduler } from '../src/infra/scheduler/fsrs'
import { createMemoryStorage } from '../src/infra/storage/memory'

let cleanup: (() => void) | undefined
afterEach(() => cleanup?.())

it('saves through the page, retains failed entries, and reuses the deck language', async () => {
  const scheduler = createFsrsScheduler()
  const storage = createMemoryStorage(scheduler)
  let id = 0
  const services = { scheduler, storage, clock: { now: () => '2026-01-01T12:00:00.000Z' }, ids: { generate: () => `id-${++id}` } }
  const container = document.createElement('div')
  document.body.append(container)
  const app = createApp(HomePage)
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
  const append = vi.spyOn(storage, 'appendEvents').mockRejectedValueOnce(new Error('disk full'))
  container.querySelector('form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
  await vi.waitFor(() => expect(container.querySelector('[role="alert"]')?.textContent).toContain('Could not save'))
  expect(front!.value).toBe('bonjour')
  expect(await storage.readEvents()).toHaveLength(0)
  container.querySelector('form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
  await vi.waitFor(() => expect(container.textContent).toContain('Saved.'))
  await vi.waitFor(() => expect(container.textContent).toContain('1 card due'))
  expect(await storage.readNotes()).toHaveLength(1)
  expect(await storage.readCards()).toHaveLength(1)
  expect(container.textContent).toContain('Language: French')
  expect(front!.value).toBe('')
  expect(append).toHaveBeenCalledTimes(2)
})