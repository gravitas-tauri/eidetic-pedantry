// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest'
import { createApp, h, nextTick, shallowRef } from 'vue'
import { RouterView } from 'vue-router'
import { router } from '../src/app/router'
import { servicesKey } from '../src/app/providers'
import { createFsrsScheduler } from '../src/infra/scheduler/fsrs'
import { createMemoryStorage } from '../src/infra/storage/memory'
import { captureNote, makeDeckEvent } from './fixtures'

let cleanup: (() => void) | undefined
const routeView = { render: () => h(RouterView) }
afterEach(() => cleanup?.())

it('adds both directions without card controls', async () => {
  await router.push('/library/add')
  const scheduler = createFsrsScheduler()
  const storage = createMemoryStorage(scheduler)
  let id = 0
  const services = { scheduler, storage, clock: { now: () => '2026-01-01T12:00:00.000Z' }, ids: { generate: () => `id-${String(++id).padStart(3, '0')}` } }
  await captureNote({ targetText: 'salut', meaning: 'hi', targetLanguageCode: 'fr', baseLanguageCode: 'en', context: '', source: '' }, services)
  const deck = (await storage.readLibrary()).decks[0]!
  await storage.appendDeckChange({ kind: 'defaults', expected: deck, cardTypes: ['recognition', 'production'] }, services.ids.generate(), services.clock.now())
  const container = document.createElement('div')
  document.body.append(container)
  const app = createApp(routeView).use(router)
  app.provide(servicesKey, shallowRef(services))
  app.mount(container)
  cleanup = () => { app.unmount(); container.remove() }
  await vi.waitFor(() => expect(container.querySelector('form')).not.toBeNull())
  expect(container.querySelector('input[type=checkbox]')).toBeNull()
  const [target, meaning] = container.querySelectorAll('textarea')
  target!.value = 'bonjour'; target!.dispatchEvent(new Event('input', { bubbles: true }))
  meaning!.value = 'hello'; meaning!.dispatchEvent(new Event('input', { bubbles: true }))
  await nextTick()
  container.querySelector('form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
  await vi.waitFor(() => expect(router.currentRoute.value.name).toBe('library'))
  expect((await storage.readCards()).map(card => card.type)).toEqual(['recognition', 'recognition', 'production'])
})

it('keeps both directions when switching decks', async () => {
  await router.push('/library/add')
  const scheduler = createFsrsScheduler()
  const storage = createMemoryStorage(scheduler)
  let id = 0
  const services = { scheduler, storage, clock: { now: () => '2026-01-01T12:00:00.000Z' }, ids: { generate: () => `id-${String(++id).padStart(3, '0')}` } }
  await storage.appendEvents([
    makeDeckEvent({ cardTypes: ['recognition'] }),
    makeDeckEvent({ id: 'travel', name: 'Travel', cardTypes: ['production'] }, '1-deck'),
  ])
  const container = document.createElement('div')
  document.body.append(container)
  const app = createApp(routeView).use(router)
  app.provide(servicesKey, shallowRef(services))
  app.mount(container)
  cleanup = () => { app.unmount(); container.remove() }
  await vi.waitFor(() => expect(container.querySelector('form')).not.toBeNull())
  const select = container.querySelector('select')!
  select.value = 'travel'; select.dispatchEvent(new Event('change', { bubbles: true }))
  await nextTick()
  select.value = 'default'; select.dispatchEvent(new Event('change', { bubbles: true }))
  await nextTick()
  select.value = 'travel'; select.dispatchEvent(new Event('change', { bubbles: true }))
  const [target, meaning] = container.querySelectorAll('textarea')
  target!.value = 'bonjour'; target!.dispatchEvent(new Event('input', { bubbles: true }))
  meaning!.value = 'hello'; meaning!.dispatchEvent(new Event('input', { bubbles: true }))
  await nextTick()
  container.querySelector('form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
  await vi.waitFor(() => expect(router.currentRoute.value.name).toBe('library'))
  expect((await storage.readNotes())[0]).toMatchObject({ deckId: 'travel', targetText: 'bonjour' })
  expect((await storage.readCards()).map(card => card.type)).toEqual(['recognition', 'production'])
})

it('retains the draft after stale defaults until a deliberate retry', async () => {
  await router.push('/library/add')
  const scheduler = createFsrsScheduler()
  const storage = createMemoryStorage(scheduler)
  let id = 0
  const services = { scheduler, storage, clock: { now: () => '2026-01-01T12:00:00.000Z' }, ids: { generate: () => `id-${String(++id).padStart(3, '0')}` } }
  await storage.appendEvents([makeDeckEvent({ cardTypes: ['recognition', 'production'] })])
  const container = document.createElement('div')
  document.body.append(container)
  const app = createApp(routeView).use(router)
  app.provide(servicesKey, shallowRef(services))
  app.mount(container)
  cleanup = () => { app.unmount(); container.remove() }
  await vi.waitFor(() => expect(container.querySelector('form')).not.toBeNull())
  const [target, meaning, context] = container.querySelectorAll('textarea')
  target!.value = 'bonjour'; target!.dispatchEvent(new Event('input', { bubbles: true }))
  meaning!.value = 'hello'; meaning!.dispatchEvent(new Event('input', { bubbles: true }))
  context!.value = 'greeting'; context!.dispatchEvent(new Event('input', { bubbles: true }))
  await nextTick()
  const deck = (await storage.readLibrary()).decks[0]!
  await storage.appendDeckChange({ kind: 'defaults', expected: deck, cardTypes: ['production'] }, services.ids.generate(), services.clock.now())
  const before = await storage.readEvents()
  container.querySelector('form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
  await vi.waitFor(() => expect(container.textContent).toContain('Nothing was saved.'))
  expect(await storage.readEvents()).toEqual(before)
  expect(await storage.readNotes()).toEqual([])
  expect([target!.value, meaning!.value, context!.value]).toEqual(['bonjour', 'hello', 'greeting'])
  await nextTick()
  container.querySelector('form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
  await vi.waitFor(() => expect(router.currentRoute.value.name).toBe('library'))
  expect(await storage.readNotes()).toHaveLength(1)
  expect((await storage.readNotes())[0]).toMatchObject({ targetText: 'bonjour', meaning: 'hello', context: 'greeting' })
  expect((await storage.readCards()).map(card => card.type)).toEqual(['recognition', 'production'])
})

it('saves through the page, retains failed entries, and reuses the deck language', async () => {
  await router.push('/library/add')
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
  const name = container.querySelector<HTMLInputElement>('form input')!
  name.value = 'Travel'; name.dispatchEvent(new Event('input', { bubbles: true }))
  const select = container.querySelector('select')!
  select.value = 'fr'
  select.dispatchEvent(new Event('change', { bubbles: true }))
  await nextTick()
  const baseLanguage = container.querySelectorAll('select')[1]!
  baseLanguage.value = 'en'
  baseLanguage.dispatchEvent(new Event('change', { bubbles: true }))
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
  await vi.waitFor(() => expect(router.currentRoute.value.name).toBe('library'))
  expect(await storage.readNotes()).toHaveLength(1)
  expect((await storage.readCards()).map(card => card.type)).toEqual(['recognition', 'production'])
  expect((await storage.readLibrary()).decks).toMatchObject([{ id: expect.stringMatching(/^id-/), name: 'Travel', cardTypes: ['recognition', 'production'] }])
  expect(append).toHaveBeenCalledTimes(2)
  report.mockRestore()
})

it('reports deck loading failures without exposing the error in the UI', async () => {
  await router.push('/library/add')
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
  await vi.waitFor(() => expect(container.textContent).toContain('Could not load deck'))
  expect(report).toHaveBeenCalledWith('[Load decks]', failure)
  expect(container.textContent).not.toContain('storage detail')
  report.mockRestore()
})
it('selects a deck of the same name created in another window and saves the kept draft there', async () => {
  await router.push('/library/add')
  const scheduler = createFsrsScheduler()
  const storage = createMemoryStorage(scheduler)
  let id = 0
  const services = { scheduler, storage, clock: { now: () => '2026-01-01T12:00:00.000Z' }, ids: { generate: () => `id-${String(++id).padStart(3, '0')}` } }
  const container = document.createElement('div')
  document.body.append(container)
  const app = createApp(routeView).use(router)
  app.provide(servicesKey, shallowRef(services))
  app.mount(container)
  cleanup = () => { app.unmount(); container.remove() }
  await vi.waitFor(() => expect(container.querySelector('form')).not.toBeNull())
  const fill = async (element: HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement, value: string) => {
    element.value = value
    element.dispatchEvent(new Event(element.tagName === 'SELECT' ? 'change' : 'input', { bubbles: true }))
    await nextTick()
  }
  const submit = () => container.querySelector('form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
  const [target, meaning] = container.querySelectorAll('textarea')
  await fill(target!, 'bonjour')
  await fill(meaning!, 'hello')
  submit()
  await vi.waitFor(() => expect(container.textContent).toContain('Enter a deck name.'))
  expect(await storage.readEvents()).toEqual([])
  await fill(container.querySelector<HTMLInputElement>('form input')!, ' travel ')
  await fill(container.querySelectorAll('select')[0]!, 'fr')
  await fill(container.querySelectorAll('select')[1]!, 'en')
  // The matching deck is not the first one.
  await storage.appendEvents([makeDeckEvent({ id: 'work', name: 'Work' }, 'work'), makeDeckEvent({ id: 'travel', name: 'Travel', baseLanguageCode: 'de' }, 'travel')])
  submit()
  await vi.waitFor(() => expect(container.textContent).toContain('Another window created a deck with that name. Nothing was saved.'))
  expect(await storage.readNotes()).toEqual([])
  expect(container.querySelector<HTMLSelectElement>('.deck select')!.value).toBe('travel')
  expect(container.textContent).toContain('Meaning (German)')
  expect(container.textContent).not.toContain('Deck name')
  expect([target!.value, meaning!.value]).toEqual(['bonjour', 'hello'])
  await vi.waitFor(() => expect(document.activeElement).toBe(target))
  submit()
  await vi.waitFor(() => expect(router.currentRoute.value.name).toBe('library'))
  expect(await storage.readNotes()).toMatchObject([{ deckId: 'travel', targetText: 'bonjour' }])
  expect((await storage.readLibrary()).decks).toHaveLength(2)
})
