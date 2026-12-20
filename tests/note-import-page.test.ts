// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest'
import { createApp, h, nextTick, shallowRef } from 'vue'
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
  await router.push('/data/import')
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
  await nextTick()
  const baseLanguage = container.querySelectorAll('select')[2]!
  baseLanguage.value = 'en'
  baseLanguage.dispatchEvent(new Event('change', { bubbles: true }))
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
  await nextTick()
  const baseLanguage = container.querySelectorAll('select')[2]!
  baseLanguage.value = 'en'
  baseLanguage.dispatchEvent(new Event('change', { bubbles: true }))
  await vi.waitFor(() => expect(container.querySelector('button')!.disabled).toBe(false))
  container.querySelector('button')!.click()
  await vi.waitFor(() => expect(container.textContent).toContain('Could not import notes'))
  expect(container.textContent).not.toContain('private')
  expect(await storage.readNotes()).toHaveLength(0)
  container.querySelector('button')!.click()
  await vi.waitFor(() => expect(container.textContent).toContain('Added 1 notes'))
})

it('does not retry a previous file when reading a new selection fails', async () => {
  const { container, storage } = await setup()
  vi.spyOn(console, 'error').mockImplementation(() => {})
  vi.spyOn(storage, 'readLibrary').mockRejectedValueOnce(new Error('storage unavailable'))
  let input = container.querySelector('input[type=file]')!
  const bytes = new TextEncoder().encode('front,back\nold,old')
  Object.defineProperty(input, 'files', { configurable: true, value: [{ arrayBuffer: async () => bytes.buffer }] })
  input.dispatchEvent(new Event('change', { bubbles: true }))
  await vi.waitFor(() => expect(container.textContent).toContain('Could not load notes'))
  expect(container.textContent).toContain('Try again')

  input = container.querySelector('input[type=file]')!
  Object.defineProperty(input, 'files', { configurable: true, value: [{ arrayBuffer: async () => { throw new Error('read failed') } }] })
  input.dispatchEvent(new Event('change', { bubbles: true }))
  await vi.waitFor(() => expect(container.textContent).toContain('Could not read the file'))
  expect(container.textContent).not.toContain('Try again')

  await selectFile(container, 'front,back\nnew,new')
  const language = container.querySelectorAll('select')[1]!
  language.value = 'fr'
  language.dispatchEvent(new Event('change', { bubbles: true }))
  await nextTick()
  const baseLanguage = container.querySelectorAll('select')[2]!
  baseLanguage.value = 'en'
  baseLanguage.dispatchEvent(new Event('change', { bubbles: true }))
  await vi.waitFor(() => expect(container.querySelector('button')!.disabled).toBe(false))
  container.querySelector('button')!.click()
  await vi.waitFor(() => expect(container.textContent).toContain('Added 1 notes'))
  expect((await storage.readNotes())[0]!.targetText).toBe('new')
})

it('recalculates the preview if another window chooses a deck language', async () => {
  const { container, storage } = await setup()
  await selectFile(container, 'front,back\na,b')
  const language = container.querySelectorAll('select')[1]!
  language.value = 'fr'
  language.dispatchEvent(new Event('change', { bubbles: true }))
  await nextTick()
  const baseLanguage = container.querySelectorAll('select')[2]!
  baseLanguage.value = 'en'
  baseLanguage.dispatchEvent(new Event('change', { bubbles: true }))
  await storage.appendEvent({ id: 'outside', schemaVersion: 1, timestamp: '2026-01-01T12:00:00.000Z', type: 'deckChanged', deck: { id: 'default', schemaVersion: 2, name: 'Default', baseLanguageCode: 'en', targetLanguageCode: 'de' } })
  await vi.waitFor(() => expect(container.querySelector('button')!.disabled).toBe(false))
  container.querySelector('button')!.click()
  await vi.waitFor(() => expect(container.textContent).toContain('Deck languages were chosen'))
  expect(container.textContent).toContain('Target language: German')
  expect(await storage.readNotes()).toHaveLength(0)
  container.querySelector('button')!.click()
  await vi.waitFor(() => expect(container.textContent).toContain('Added 1 notes'))
  expect((await storage.readLibrary()).decks[0]!.targetLanguageCode).toBe('de')
})

it('preserves refresh errors after a deck language conflict and allows retry', async () => {
  const { container, storage } = await setup()
  vi.spyOn(console, 'error').mockImplementation(() => {})
  await selectFile(container, 'front,back\na,b')
  const language = container.querySelectorAll('select')[1]!
  language.value = 'fr'
  language.dispatchEvent(new Event('change', { bubbles: true }))
  await nextTick()
  const baseLanguage = container.querySelectorAll('select')[2]!
  baseLanguage.value = 'en'
  baseLanguage.dispatchEvent(new Event('change', { bubbles: true }))
  await storage.appendEvent({ id: 'outside', schemaVersion: 1, timestamp: '2026-01-01T12:00:00.000Z', type: 'deckChanged', deck: { id: 'default', schemaVersion: 2, name: 'Default', baseLanguageCode: 'en', targetLanguageCode: 'de' } })
  vi.spyOn(storage, 'readLibrary').mockRejectedValueOnce(new Error('storage unavailable'))
  await vi.waitFor(() => expect(container.querySelector('button')!.disabled).toBe(false))
  container.querySelector('button')!.click()
  await vi.waitFor(() => expect(container.textContent).toContain('Could not load notes'))
  expect(container.textContent).not.toContain('Check the updated preview')
  expect(container.textContent).not.toContain('notes to add')
  const retry = [...container.querySelectorAll('button')].find(button => button.textContent?.includes('Try again'))!
  retry.click()
  await vi.waitFor(() => expect(container.textContent).toContain('Target language: German'))
})