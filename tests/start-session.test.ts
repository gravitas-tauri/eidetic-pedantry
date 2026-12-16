// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest'
import { createApp, nextTick, shallowRef } from 'vue'
import StartSession from '../src/app/StartSession.vue'
import { servicesKey } from '../src/app/providers'
import { createFsrsScheduler } from '../src/infra/scheduler/fsrs'
import { createMemoryStorage } from '../src/infra/storage/memory'
import { addNote } from '../src/modules/capture'

let cleanup: (() => void) | undefined
afterEach(() => { cleanup?.(); cleanup = undefined; vi.restoreAllMocks() })

function setup() {
  const scheduler = createFsrsScheduler()
  const storage = createMemoryStorage(scheduler)
  let id = 0
  const services = { scheduler, storage, clock: { now: () => '2026-01-01T12:00:00.000Z' }, ids: { generate: () => `id-${++id}` } }
  const container = document.createElement('div')
  document.body.append(container)
  const app = createApp(StartSession)
  app.provide(servicesKey, shallowRef(services))
  app.mount(container)
  cleanup = () => { app.unmount(); container.remove() }
  return { services, storage, container }
}

it('prepares a session from saved cards, showing pending and empty states', async () => {
  const { services, storage, container } = setup()
  const button = container.querySelector('button')!
  let release!: () => void
  const read = storage.readEvents.bind(storage)
  vi.spyOn(storage, 'readEvents').mockImplementationOnce(async () => {
    await new Promise<void>(resolve => { release = resolve })
    return read()
  })
  button.click()
  await nextTick()
  expect(button.disabled).toBe(true)
  expect(container.textContent).toContain('Preparing your session')
  release()
  await vi.waitFor(() => expect(container.textContent).toContain('No cards are available'))
  await addNote({ front: 'bonjour', back: 'hello', languageCode: 'fr', context: '', source: '' }, services)
  button.click()
  await vi.waitFor(() => expect(container.textContent).toContain('Session started with 1 card'))
  expect(container.textContent).toContain('bonjour')
  expect(container.textContent).not.toContain('hello')
  expect([...container.querySelectorAll('button')].some(item => item.textContent?.trim() === 'Good')).toBe(false)
  ;[...container.querySelectorAll('button')].find(item => item.textContent?.trim() === 'Reveal answer')!.click()
  await nextTick()
  expect(container.textContent).toContain('hello')
  ;[...container.querySelectorAll('button')].find(item => item.textContent?.trim() === 'Good')!.click()
  await vi.waitFor(() => expect(container.textContent).toContain('Session complete'))
  const events = await storage.readEvents()
  expect(events.filter(event => event.type === 'cardReviewed')).toHaveLength(1)
})

it('keeps the answer visible and allows retry when a grade cannot be saved', async () => {
  const { services, storage, container } = setup()
  await addNote({ front: 'bonjour', back: 'hello', languageCode: 'fr', context: '', source: '' }, services)
  container.querySelector('button')!.click()
  await vi.waitFor(() => expect(container.textContent).toContain('bonjour'))
  ;[...container.querySelectorAll('button')].find(item => item.textContent?.trim() === 'Reveal answer')!.click()
  await nextTick()
  vi.spyOn(console, 'error').mockImplementation(() => {})
  vi.spyOn(storage, 'appendEvent').mockRejectedValueOnce(new Error('disk full'))
  ;[...container.querySelectorAll('button')].find(item => item.textContent?.trim() === 'Again')!.click()
  await vi.waitFor(() => expect(container.querySelector('[role="alert"]')?.textContent).toContain('Could not save'))
  expect(container.textContent).toContain('hello')
  ;[...container.querySelectorAll('button')].find(item => item.textContent?.trim() === 'Again')!.click()
  await vi.waitFor(() => expect(container.textContent).toContain('Session complete'))
})

it('reports failures and permits retry', async () => {
  const { storage, container } = setup()
  const failure = new Error('disk error')
  vi.spyOn(console, 'error').mockImplementation(() => {})
  vi.spyOn(storage, 'readEvents').mockRejectedValueOnce(failure)
  const button = container.querySelector('button')!
  button.click()
  await vi.waitFor(() => expect(container.querySelector('[role="alert"]')?.textContent).toContain('Could not start'))
  expect(console.error).toHaveBeenCalledWith('[Start session]', failure)
  button.click()
  await vi.waitFor(() => expect(container.textContent).toContain('No cards are available'))
})