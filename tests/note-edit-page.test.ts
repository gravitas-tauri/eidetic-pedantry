// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest'
import { createApp, h, nextTick, shallowRef } from 'vue'
import { RouterView } from 'vue-router'
import { router } from '../src/app/router'
import { servicesKey } from '../src/app/providers'
import { createFsrsScheduler } from '../src/infra/scheduler/fsrs'
import { createMemoryStorage } from '../src/infra/storage/memory'

const note = { id: 'n', schemaVersion: 1 as const, front: 'bonjour', back: 'hello', languageCode: 'fr', tags: [] }
const time = '2026-01-01T12:00:00.000Z'
let cleanup: (() => void) | undefined
afterEach(() => { cleanup?.(); cleanup = undefined; vi.restoreAllMocks() })

async function setup(path = '/library/n/edit', seed = true) {
  const scheduler = createFsrsScheduler()
  const storage = createMemoryStorage(scheduler)
  if (seed) await storage.appendEvent({ id: 'add', schemaVersion: 1, timestamp: time, type: 'noteAdded', note })
  const services = { scheduler, storage, clock: { now: () => time }, ids: { generate: () => 'edit' } }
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

function input(element: HTMLTextAreaElement, value: string) {
  element.value = value
  element.dispatchEvent(new Event('input', { bubbles: true }))
}
function submit(container: HTMLElement) {
  container.querySelector('form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
}
function button(container: HTMLElement, text: string) {
  return [...container.querySelectorAll('button')].find(item => item.textContent?.includes(text))!
}

it('opens a direct route, validates, retains failed entries and saves', async () => {
  const { container, storage } = await setup()
  await vi.waitFor(() => expect(container.querySelector('form')).not.toBeNull())
  const front = container.querySelector('textarea')!
  input(front, '   ')
  submit(container)
  await nextTick()
  expect(front.getAttribute('aria-invalid')).toBe('true')
  expect(container.textContent).toContain('Enter text for the front')
  input(front, 'salut')
  vi.spyOn(console, 'error').mockImplementation(() => {})
  vi.spyOn(storage, 'appendNoteEdit').mockRejectedValueOnce(new Error('disk'))
  submit(container)
  await vi.waitFor(() => expect(container.textContent).toContain('Could not save'))
  expect(front.value).toBe('salut')
  submit(container)
  await vi.waitFor(() => expect(container.textContent).toContain('Saved.'))
  expect((await storage.readNotes())[0]?.front).toBe('salut')
})

it('keeps a stale draft until an explicitly confirmed successful reload', async () => {
  const { container, storage } = await setup()
  await vi.waitFor(() => expect(container.querySelector('form')).not.toBeNull())
  const front = container.querySelector('textarea')!
  input(front, 'draft')
  await storage.appendNoteEdit(note, { ...note, back: 'changed' }, 'other', time)
  submit(container)
  await vi.waitFor(() => expect(container.textContent).toContain('changed or was deleted'))
  expect(front.value).toBe('draft')
  const confirm = vi.spyOn(window, 'confirm').mockReturnValueOnce(false).mockReturnValue(true)
  button(container, 'Reload note').click()
  expect(front.value).toBe('draft')
  vi.spyOn(console, 'error').mockImplementation(() => {})
  vi.spyOn(storage, 'readNotes').mockRejectedValueOnce(new Error('disk'))
  button(container, 'Reload note').click()
  await vi.waitFor(() => expect(container.textContent).toContain('Could not reload'))
  expect(front.value).toBe('draft')
  button(container, 'Reload note').click()
  await vi.waitFor(() => expect(front.value).toBe('bonjour'))
  expect(container.querySelectorAll('textarea')[1]!.value).toBe('changed')
  expect(confirm).toHaveBeenCalledTimes(3)
})

it('warns on cancel and route changes and handles missing notes', async () => {
  const { container } = await setup()
  await vi.waitFor(() => expect(container.querySelector('form')).not.toBeNull())
  input(container.querySelector('textarea')!, 'draft')
  await nextTick()
  const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false)
  button(container, 'Cancel').click()
  await nextTick()
  expect(router.currentRoute.value.path).toBe('/library/n/edit')
  await router.push('/library/missing/edit')
  expect(router.currentRoute.value.path).toBe('/library/n/edit')
  confirm.mockReturnValue(true)
  await router.push('/library/missing/edit')
  await vi.waitFor(() => expect(container.textContent).toContain('Note not found'))
})

it('shows load errors and retries without exposing details', async () => {
  const { container, storage } = await setup('/library/missing/edit', false)
  await vi.waitFor(() => expect(container.textContent).toContain('Note not found'))
  vi.spyOn(console, 'error').mockImplementation(() => {})
  vi.spyOn(storage, 'readNotes').mockRejectedValueOnce(new Error('private detail'))
  await router.push('/library/n/edit')
  await vi.waitFor(() => expect(container.textContent).toContain('Could not load'))
  expect(container.textContent).not.toContain('private detail')
  button(container, 'Try again').click()
  await vi.waitFor(() => expect(container.textContent).toContain('Note not found'))
})

it('retains the draft when the note was deleted and reload cannot find it', async () => {
  const { container, storage } = await setup()
  await vi.waitFor(() => expect(container.querySelector('form')).not.toBeNull())
  const front = container.querySelector('textarea')!
  input(front, 'draft')
  await storage.appendEvent({ id: 'delete', schemaVersion: 1, timestamp: '2026-01-02T00:00:00.000Z', type: 'noteDeleted', noteId: 'n' })
  submit(container)
  await vi.waitFor(() => expect(container.textContent).toContain('changed or was deleted'))
  vi.spyOn(window, 'confirm').mockReturnValue(true)
  button(container, 'Reload note').click()
  await vi.waitFor(() => expect(container.textContent).toContain('no longer exists'))
  expect(front.value).toBe('draft')
  const event = new Event('beforeunload', { cancelable: true })
  window.dispatchEvent(event)
  expect(event.defaultPrevented).toBe(true)
})

it('confirms deletion, warns about a draft, and navigates without a second guard prompt', async () => {
  const { container, storage } = await setup()
  await vi.waitFor(() => expect(container.querySelector('form')).not.toBeNull())
  const front = container.querySelector('textarea')!
  input(front, 'draft')
  await nextTick()
  const confirm = vi.spyOn(window, 'confirm').mockReturnValueOnce(false).mockReturnValueOnce(true)
  button(container, 'Delete note').click()
  expect(confirm).toHaveBeenCalledWith(expect.stringMatching(/note and its cards.*event log and review history.*unsaved draft/i))
  expect(await storage.readNotes()).toEqual([note])
  expect(front.value).toBe('draft')
  button(container, 'Delete note').click()
  await vi.waitFor(() => expect(router.currentRoute.value.name).toBe('library'))
  expect(confirm).toHaveBeenCalledTimes(2)
  expect(await storage.readNotes()).toEqual([])
})

it('retains the draft on deletion errors and stale conflicts, allowing reload', async () => {
  const { container, storage } = await setup()
  await vi.waitFor(() => expect(container.querySelector('form')).not.toBeNull())
  const front = container.querySelector('textarea')!
  input(front, 'draft')
  vi.spyOn(window, 'confirm').mockReturnValue(true)
  vi.spyOn(console, 'error').mockImplementation(() => {})
  vi.spyOn(storage, 'appendNoteDeletion').mockRejectedValueOnce(new Error('disk'))
  button(container, 'Delete note').click()
  await vi.waitFor(() => expect(container.textContent).toContain('Could not delete'))
  expect(front.value).toBe('draft')
  await storage.appendNoteEdit(note, { ...note, back: 'changed' }, 'other', time)
  button(container, 'Delete note').click()
  await vi.waitFor(() => expect(container.textContent).toContain('changed or was deleted'))
  expect(front.value).toBe('draft')
  expect(button(container, 'Delete note').disabled).toBe(true)
  button(container, 'Reload note').click()
  await vi.waitFor(() => expect(container.querySelectorAll('textarea')[1]!.value).toBe('changed'))
})

it('blocks duplicate actions and navigation while deletion is in flight', async () => {
  const { container, storage } = await setup()
  await vi.waitFor(() => expect(container.querySelector('form')).not.toBeNull())
  vi.spyOn(window, 'confirm').mockReturnValue(true)
  let finish!: () => void
  const pending = new Promise<void>(resolve => { finish = resolve })
  const append = vi.spyOn(storage, 'appendNoteDeletion').mockReturnValue(pending)
  button(container, 'Delete note').click()
  button(container, 'Delete note').click()
  submit(container)
  await nextTick()
  expect(append).toHaveBeenCalledTimes(1)
  expect(container.textContent).toContain('Deleting…')
  await router.push('/')
  expect(router.currentRoute.value.path).toBe('/library/n/edit')
  finish()
  await vi.waitFor(() => expect(router.currentRoute.value.name).toBe('library'))
})