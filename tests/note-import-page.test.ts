// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest'
import { createApp, h, shallowRef } from 'vue'
import { RouterView } from 'vue-router'
import { router } from '../src/app/router'
import { servicesKey } from '../src/app/providers'
import { createFsrsScheduler } from '../src/infra/scheduler/fsrs'
import { createMemoryStorage } from '../src/infra/storage/memory'

let cleanup: (() => void) | undefined
afterEach(() => { cleanup?.(); cleanup = undefined; vi.restoreAllMocks() })

async function setup() {
  const scheduler = createFsrsScheduler()
  const storage = createMemoryStorage(scheduler)
  let id = 0
  const services = { scheduler, storage, clock: { now: () => '2026-01-01T12:00:00.000Z' }, ids: { generate: () => `id-${String(++id).padStart(4, '0')}` } }
  await router.push('/notes/import')
  const container = document.createElement('div')
  document.body.append(container)
  const app = createApp({ render: () => h(RouterView) }).use(router)
  app.provide(servicesKey, shallowRef(services))
  app.mount(container)
  cleanup = () => { app.unmount(); container.remove() }
  return { container, storage }
}

async function selectFile(container: HTMLElement, text: string) {
  const input = container.querySelector('input[type=file]')!
  const bytes = new TextEncoder().encode(text)
  Object.defineProperty(input, 'files', { configurable: true, value: [{ arrayBuffer: async () => bytes.buffer }] })
  input.dispatchEvent(new Event('change', { bubbles: true }))
  await vi.waitFor(() => expect(container.textContent).toContain('notes to add'))
}

it('previews valid and problem rows before saving', async () => {
  const { container, storage } = await setup()
  await selectFile(container, 'front,back\nbonjour,hello\n,missing')
  expect(container.textContent).toContain('1 problem rows')
  expect(await storage.readNotes()).toHaveLength(0)
  const language = container.querySelectorAll('select')[1]!
  language.value = 'fr'
  language.dispatchEvent(new Event('change', { bubbles: true }))
  await vi.waitFor(() => expect(container.querySelector('button')!.disabled).toBe(false))
  container.querySelector('button')!.click()
  await vi.waitFor(() => expect(container.textContent).toContain('Added 1 notes'))
  expect(await storage.readNotes()).toHaveLength(1)
  expect(await storage.readCards()).toHaveLength(1)
})

it('retains the preview after a failed save and permits retry', async () => {
  const { container, storage } = await setup()
  vi.spyOn(console, 'error').mockImplementation(() => {})
  vi.spyOn(storage, 'appendEvents').mockRejectedValueOnce(new Error('private'))
  await selectFile(container, 'front,back\na,b')
  const language = container.querySelectorAll('select')[1]!
  language.value = 'fr'
  language.dispatchEvent(new Event('change', { bubbles: true }))
  await vi.waitFor(() => expect(container.querySelector('button')!.disabled).toBe(false))
  container.querySelector('button')!.click()
  await vi.waitFor(() => expect(container.textContent).toContain('Could not import notes'))
  expect(container.textContent).not.toContain('private')
  expect(await storage.readNotes()).toHaveLength(0)
  container.querySelector('button')!.click()
  await vi.waitFor(() => expect(container.textContent).toContain('Added 1 notes'))
})

it('recalculates the preview if another window chooses a deck language', async () => {
  const { container, storage } = await setup()
  await selectFile(container, 'front,back\na,b')
  const language = container.querySelectorAll('select')[1]!
  language.value = 'fr'
  language.dispatchEvent(new Event('change', { bubbles: true }))
  await storage.appendEvent({ id: 'outside', schemaVersion: 1, timestamp: '2026-01-01T12:00:00.000Z', type: 'deckChanged', deck: { id: 'default', schemaVersion: 1, name: 'Default', languageCode: 'de' } })
  await vi.waitFor(() => expect(container.querySelector('button')!.disabled).toBe(false))
  container.querySelector('button')!.click()
  await vi.waitFor(() => expect(container.textContent).toContain('default deck language is now de'))
  expect(container.textContent).toContain('Deck language: de')
  expect(await storage.readNotes()).toHaveLength(0)
  container.querySelector('button')!.click()
  await vi.waitFor(() => expect(container.textContent).toContain('Added 1 notes'))
  expect((await storage.readNotes())[0]!.languageCode).toBe('de')
})