// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest'
import { createApp, nextTick } from 'vue'
import { createMemoryHistory, createRouter } from 'vue-router'
import App from '../src/App.vue'
import { createServices } from '../src/app/providers'
import type { Services } from '../src/app/providers'
import { routes } from '../src/app/router'
import { createFsrsScheduler } from '../src/infra/scheduler/fsrs'
import { createMemoryStorage } from '../src/infra/storage/memory'
import { makeDeckEvent, makeNote, makeNoteEvents } from './fixtures'

vi.mock('../src/app/providers', async (original) => ({
  ...await original<typeof import('../src/app/providers')>(),
  createServices: vi.fn(),
}))

const note = makeNote()
const time = '2026-01-01T12:00:00.000Z'
let cleanup = () => {}
afterEach(() => { cleanup(); vi.restoreAllMocks() })
const flush = async () => { for (let i = 0; i < 6; i++) { await Promise.resolve(); await nextTick() } }

async function mount(path: string) {
  const scheduler = createFsrsScheduler()
  const storage = createMemoryStorage(scheduler)
  await storage.appendEvents([makeDeckEvent(), ...makeNoteEvents({ note, timestamp: time, noteEventId: 'add', cardEventId: 'card' })])
  let id = 0
  const services = { scheduler, storage, clock: { now: () => time }, ids: { generate: () => `new-${++id}` } }
  vi.mocked(createServices).mockResolvedValueOnce(services as unknown as Services)
  const router = createRouter({ history: createMemoryHistory(), routes })
  await router.push(path)
  await router.isReady()
  const element = document.createElement('div')
  document.body.append(element)
  const app = createApp(App).use(router)
  app.mount(element)
  cleanup = () => { app.unmount(); element.remove() }
  return { element, router, storage }
}
const header = (element: HTMLElement) => element.querySelector('header')!
const tabs = (element: HTMLElement) => element.querySelector('nav[aria-label="Main"]')
const button = (scope: Element, label: string) => [...scope.querySelectorAll('button')].find(item => item.textContent?.trim() === label)
const input = (element: HTMLTextAreaElement, value: string) => { element.value = value; element.dispatchEvent(new Event('input', { bubbles: true })) }

it.each([['/library/add', 'Add note'], ['/library/n/edit', 'Edit note']])('puts Cancel left and Save right of the title on %s, without tabs', async (path, title) => {
  const { element } = await mount(path)
  await vi.waitFor(() => expect(button(header(element), 'Save')).toBeDefined())
  const order = [...header(element).querySelectorAll('button, a, h1')].map(item => item.textContent?.trim())
  expect(order).toEqual(['Cancel', title, 'Save'])
  expect(tabs(element)).toBeNull()
  expect(element.querySelector('main')!.classList.contains('has-tabs')).toBe(false)
  for (const label of ['Cancel', 'Save']) expect(button(element.querySelector('main form')!, label)).toBeUndefined()
  expect(button(header(element), 'Save')!.form).toBe(element.querySelector('main form'))
})

it('cancels back to Library, keeps a draft when asked to stay, and restores the tabs', async () => {
  const { element, router } = await mount('/library/add')
  await vi.waitFor(() => expect(button(header(element), 'Cancel')).toBeDefined())
  input(element.querySelector('textarea')!, 'draft')
  await nextTick()
  const confirm = vi.spyOn(window, 'confirm').mockReturnValueOnce(false).mockReturnValueOnce(true)
  button(header(element), 'Cancel')!.click()
  await flush()
  expect(router.currentRoute.value.name).toBe('note-add')
  expect(element.querySelector('textarea')!.value).toBe('draft')
  button(header(element), 'Cancel')!.click()
  await vi.waitFor(() => expect(router.currentRoute.value.name).toBe('library'))
  await flush()
  expect(confirm).toHaveBeenCalledTimes(2)
  expect(tabs(element)).not.toBeNull()
  expect(button(header(element), 'Cancel')).toBeUndefined()
  expect(button(header(element), 'Save')).toBeUndefined()
})

it('saves once from the header and keeps focus there when the write fails', async () => {
  const { element, storage } = await mount('/library/n/edit')
  await vi.waitFor(() => expect(button(header(element), 'Save')).toBeDefined())
  input(element.querySelector('textarea')!, 'salut')
  await nextTick()
  vi.spyOn(console, 'error').mockImplementation(() => {})
  let fail!: (cause: Error) => void
  const append = vi.spyOn(storage, 'appendNoteEdit').mockReturnValueOnce(new Promise((_, reject) => { fail = reject }))
  const save = button(header(element), 'Save')!
  save.focus()
  save.click()
  await vi.waitFor(() => expect(save.textContent?.trim()).toBe('Saving…'))
  save.click()
  await flush()
  expect(append).toHaveBeenCalledTimes(1)
  expect(save.getAttribute('aria-disabled')).toBe('true')
  fail(new Error('disk'))
  await vi.waitFor(() => expect(element.textContent).toContain('Could not save your note'))
  expect(document.activeElement).toBe(save)
  save.click()
  await vi.waitFor(() => expect(element.textContent).toContain('salut'))
  expect((await storage.readNotes())[0]?.targetText).toBe('salut')
})

it('moves focus to Reload note when another window changed the note', async () => {
  const { element, storage } = await mount('/library/n/edit')
  await vi.waitFor(() => expect(button(header(element), 'Save')).toBeDefined())
  input(element.querySelector('textarea')!, 'draft')
  await storage.appendNoteEdit(note, { ...note, meaning: 'changed' }, 'other', time)
  const save = button(header(element), 'Save')!
  save.focus()
  save.click()
  await vi.waitFor(() => expect(button(element, 'Reload note')).toBeDefined())
  await vi.waitFor(() => expect(document.activeElement).toBe(button(element, 'Reload note')))
  expect(save.disabled).toBe(true)
})

it('offers a way back when the note is missing', async () => {
  const { element } = await mount('/library/missing/edit')
  await vi.waitFor(() => expect(element.textContent).toContain('Note not found'))
  expect(header(element).querySelector('a.header-back')?.getAttribute('aria-label')).toBe('Back to Library')
  expect(tabs(element)).toBeNull()
})

it('uses the same header while editing in a session, then restores the session header', async () => {
  const { element } = await mount('/')
  await vi.waitFor(() => expect(element.querySelector<HTMLAnchorElement>('a[href="/study/objective"]')).not.toBeNull())
  element.querySelector<HTMLAnchorElement>('a[href="/study/objective"]')!.click()
  await vi.waitFor(() => expect(button(element, 'Start session')?.disabled).toBe(false))
  button(element, 'Start session')!.click()
  await vi.waitFor(() => expect(button(element, 'Edit note')).toBeDefined())
  button(element, 'Edit note')!.click()
  await vi.waitFor(() => expect(button(header(element), 'Save')).toBeDefined())
  expect(element.querySelector('h1')?.textContent?.trim()).toBe('Edit note')
  expect(button(header(element), 'End session')).toBeUndefined()
  expect(tabs(element)).toBeNull()
  button(header(element), 'Cancel')!.click()
  await vi.waitFor(() => expect(button(header(element), 'End session')).toBeDefined())
  expect(element.querySelector('h1')?.textContent?.trim()).toBe('Card 1 of 2')
  expect(button(header(element), 'Cancel')).toBeUndefined()
  expect(document.activeElement?.textContent?.trim()).toBe('Reveal answer')
})
