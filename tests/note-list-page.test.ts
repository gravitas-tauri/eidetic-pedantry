// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest'
import { createApp, h, shallowRef } from 'vue'
import { RouterView } from 'vue-router'
import { router } from '../src/app/router'
import { servicesKey } from '../src/app/providers'
import { createFsrsScheduler } from '../src/infra/scheduler/fsrs'
import { createMemoryStorage } from '../src/infra/storage/memory'
import type { Note } from '../src/core/model'

const note: Note = { id: 'n', schemaVersion: 1, front: 'bonjour', back: 'hello', languageCode: 'fr', tags: [] }
const time = '2026-01-01T12:00:00.000Z'
let cleanup: (() => void) | undefined
afterEach(() => { cleanup?.(); cleanup = undefined; vi.restoreAllMocks() })

async function setup(path = '/notes') {
  const scheduler = createFsrsScheduler()
  const storage = createMemoryStorage(scheduler)
  const services = { scheduler, storage, clock: { now: () => time }, ids: { generate: () => 'delete' } }
  await router.push(path)
  await router.isReady()
  const container = document.createElement('div')
  document.body.append(container)
  const app = createApp({ render: () => h(RouterView) }).use(router)
  app.provide(servicesKey, shallowRef(services))
  app.mount(container)
  cleanup = () => { app.unmount(); container.remove() }
  return { container, storage }
}

it('shows loading and empty states', async () => {
  const { container } = await setup()
  expect(container.querySelector('[role="status"]')?.textContent).toContain('Loading notes')
  await vi.waitFor(() => expect(container.textContent).toContain('No notes yet'))
})

it('reports read failures and retries without showing an empty list', async () => {
  const { container, storage } = await setup('/')
  const failure = new Error('private storage detail')
  vi.spyOn(storage, 'readNotes').mockRejectedValueOnce(failure)
  const report = vi.spyOn(console, 'error').mockImplementation(() => {})
  await router.push('/notes')
  await vi.waitFor(() => expect(container.querySelector('[role="alert"]')?.textContent).toContain('Could not load'))
  expect(container.textContent).not.toContain('No notes yet')
  expect(container.textContent).not.toContain('private storage detail')
  expect(report).toHaveBeenCalledWith('[Load notes]', failure)
  container.querySelector('button')!.click()
  await vi.waitFor(() => expect(container.textContent).toContain('No notes yet'))
})

it.each(['front', 'back', 'context', 'source', 'language'])('confirms before discarding a capture draft containing only %s', async (field) => {
  const { container } = await setup('/')
  await vi.waitFor(() => expect(container.querySelector('form')).not.toBeNull())
  const element = field === 'language'
    ? container.querySelector('select')!
    : field === 'source'
      ? container.querySelector<HTMLInputElement>('form input')!
      : container.querySelectorAll('textarea')[{ front: 0, back: 1, context: 2 }[field as 'front' | 'back' | 'context']]!
  element.value = field === 'language' ? 'fr' : 'draft'
  element.dispatchEvent(new Event(field === 'language' ? 'change' : 'input', { bubbles: true }))
  const confirm = vi.spyOn(window, 'confirm').mockReturnValueOnce(false).mockReturnValueOnce(true)
  const link = [...container.querySelectorAll('a')].find(item => item.textContent === 'Notes')!
  link.click()
  await vi.waitFor(() => expect(confirm).toHaveBeenCalledTimes(1))
  expect(router.currentRoute.value.name).toBe('home')
  expect(element.value).toBe(field === 'language' ? 'fr' : 'draft')
  link.click()
  await vi.waitFor(() => expect(router.currentRoute.value.name).toBe('notes'))
  expect(confirm).toHaveBeenCalledTimes(2)
})

it('navigates from home to a note and refreshes the list after deletion', async () => {
  const { container, storage } = await setup('/')
  await storage.appendEvent({ id: 'add', schemaVersion: 1, timestamp: time, type: 'noteAdded', note })
  const notesLink = [...container.querySelectorAll('a')].find(link => link.textContent === 'Notes')!
  notesLink.click()
  await vi.waitFor(() => expect(container.textContent).toContain('bonjour — hello'))
  const noteLink = [...container.querySelectorAll('a')].find(link => link.textContent?.includes('bonjour'))!
  expect(noteLink.getAttribute('href')).toBe('#/notes/n/edit')
  noteLink.click()
  await vi.waitFor(() => expect(container.querySelector('form')).not.toBeNull())
  vi.spyOn(window, 'confirm').mockReturnValue(true)
  const deleteButton = [...container.querySelectorAll('button')].find(button => button.textContent?.includes('Delete note'))!
  deleteButton.click()
  await vi.waitFor(() => expect(router.currentRoute.value.name).toBe('home'))
  await router.push('/notes')
  await vi.waitFor(() => expect(container.textContent).toContain('No notes yet'))
  expect(container.textContent).not.toContain('bonjour')
})