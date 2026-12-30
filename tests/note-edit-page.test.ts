// @vitest-environment jsdom
import { makeDeckEvent, makeNote, makeNoteEvents } from './fixtures'
import { afterEach, expect, it, vi } from 'vitest'
import { createApp, h, nextTick, shallowRef } from 'vue'
import { RouterView } from 'vue-router'
import { router } from '../src/app/router'
import { servicesKey } from '../src/app/providers'
import { createFsrsScheduler } from '../src/infra/scheduler/fsrs'
import { createMemoryStorage } from '../src/infra/storage/memory'

const note = makeNote()
const time = '2026-01-01T12:00:00.000Z'
let cleanup: (() => void) | undefined
afterEach(() => { cleanup?.(); cleanup = undefined; vi.restoreAllMocks() })

async function setup(path = '/library/n/edit', seed = true) {
  const scheduler = createFsrsScheduler()
  const storage = createMemoryStorage(scheduler)
  if (seed) {
    await storage.appendEvents([
      makeDeckEvent(),
      ...makeNoteEvents({ note, timestamp: time, noteEventId: 'add', cardEventId: 'card' }),
    ])
  }
  let id = 0
  const services = { scheduler, storage, clock: { now: () => time }, ids: { generate: () => 'edit-' + ++id } }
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

function input(element: HTMLTextAreaElement | HTMLInputElement, value: string) {
  element.value = value
  element.dispatchEvent(new Event('input', { bubbles: true }))
}
function submit(container: HTMLElement) {
  container.querySelector('form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
}
function button(container: HTMLElement, text: string) {
  return [...container.querySelectorAll('button')].find(item => item.textContent?.includes(text))!
}
const dialog = (container: HTMLElement) => container.querySelector('dialog')!
const dialogButton = (container: HTMLElement, text: string) => button(dialog(container), text)

it('opens a direct route, validates, retains failed entries and saves', async () => {
  const { container, storage } = await setup()
  await vi.waitFor(() => expect(container.querySelector('form')).not.toBeNull())
  const front = container.querySelector('textarea')!
  input(front, '   ')
  submit(container)
  await nextTick()
  expect(front.getAttribute('aria-invalid')).toBe('true')
  expect(container.textContent).toContain('Enter target text')
  input(front, 'salut')
  vi.spyOn(console, 'error').mockImplementation(() => {})
  vi.spyOn(storage, 'appendNoteEdit').mockRejectedValueOnce(new Error('disk'))
  submit(container)
  await vi.waitFor(() => expect(container.textContent).toContain('Could not save'))
  expect(front.value).toBe('salut')
  submit(container)
  await vi.waitFor(() => expect(container.textContent).toContain('Saved.'))
  expect((await storage.readNotes())[0]?.targetText).toBe('salut')
})

it('keeps a stale draft until an explicitly confirmed successful reload', async () => {
  const { container, storage } = await setup()
  await vi.waitFor(() => expect(container.querySelector('form')).not.toBeNull())
  const front = container.querySelector('textarea')!
  input(front, 'draft')
  await storage.appendNoteEdit(note, { ...note, meaning: 'changed' }, 'other', time)
  submit(container)
  await vi.waitFor(() => expect(container.textContent).toContain('changed or was deleted'))
  expect(front.value).toBe('draft')
  const confirm = vi.spyOn(window, 'confirm').mockReturnValueOnce(false).mockReturnValue(true)
  button(container, 'Reload note').click()
  expect(front.value).toBe('draft')
  vi.spyOn(console, 'error').mockImplementation(() => {})
  vi.spyOn(storage, 'readLibrary').mockRejectedValueOnce(new Error('disk'))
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
  vi.spyOn(storage, 'readLibrary').mockRejectedValueOnce(new Error('private detail'))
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

it('confirms deletion in a dialog, warns about a draft, and navigates without a second guard prompt (J3, E5)', async () => {
  const { container, storage } = await setup()
  await vi.waitFor(() => expect(container.querySelector('form')).not.toBeNull())
  const front = container.querySelector('textarea')!
  input(front, 'draft')
  await nextTick()
  const confirm = vi.spyOn(window, 'confirm')
  const open = button(container, 'Delete note')
  open.focus()
  open.click()
  await vi.waitFor(() => expect(dialog(container).open).toBe(true))
  expect(dialog(container).textContent).toContain('This deletes the note and its 1 card. Review history is kept in the event log.')
  expect(dialog(container).textContent).toContain('Your unsaved changes will be lost.')
  expect(document.activeElement).toBe(dialogButton(container, 'Cancel'))

  dialogButton(container, 'Cancel').click()
  await vi.waitFor(() => expect(dialog(container).open).toBe(false))
  expect(document.activeElement).toBe(open)
  expect(await storage.readNotes()).toEqual([note])
  expect(front.value).toBe('draft')

  open.click()
  await vi.waitFor(() => expect(dialog(container).open).toBe(true))
  dialogButton(container, 'Delete note').click()
  await vi.waitFor(() => expect(router.currentRoute.value.name).toBe('library'))
  expect(router.options.history.state?.notice).toBe('Note deleted')
  expect(confirm).not.toHaveBeenCalled()
  expect(await storage.readNotes()).toEqual([])
})

it('keeps the dialog open on deletion errors and stale conflicts, retaining the draft (E6)', async () => {
  const { container, storage } = await setup()
  await vi.waitFor(() => expect(container.querySelector('form')).not.toBeNull())
  const front = container.querySelector('textarea')!
  input(front, 'draft')
  vi.spyOn(console, 'error').mockImplementation(() => {})
  vi.spyOn(storage, 'appendNoteDeletion').mockRejectedValueOnce(new Error('disk'))
  button(container, 'Delete note').click()
  await vi.waitFor(() => expect(dialog(container).open).toBe(true))
  dialogButton(container, 'Delete note').click()
  await vi.waitFor(() => expect(dialog(container).textContent).toContain('Could not delete your note. Nothing was deleted.'))
  expect(dialog(container).open).toBe(true)
  expect(dialogButton(container, 'Delete note').disabled).toBe(false)
  expect(front.value).toBe('draft')

  await storage.appendNoteEdit(note, { ...note, meaning: 'changed' }, 'other', time)
  dialogButton(container, 'Delete note').click()
  await vi.waitFor(() => expect(dialog(container).textContent).toContain('changed or was deleted elsewhere'))
  expect(dialogButton(container, 'Delete note').disabled).toBe(true)
  dialogButton(container, 'Cancel').click()
  await vi.waitFor(() => expect(dialog(container).open).toBe(false))
  await vi.waitFor(() => expect(document.activeElement).toBe(button(container, 'Reload note')))
  expect(container.textContent).toContain('Reload to see the latest note')
  expect(front.value).toBe('draft')
  expect(button(container, 'Delete note').disabled).toBe(true)
  expect((await storage.readNotes())[0]?.meaning).toBe('changed')
  vi.spyOn(window, 'confirm').mockReturnValue(true)
  button(container, 'Reload note').click()
  await vi.waitFor(() => expect(container.querySelectorAll('textarea')[1]!.value).toBe('changed'))
})

it('blocks duplicate actions and navigation while deletion is in flight', async () => {
  const { container, storage } = await setup()
  await vi.waitFor(() => expect(container.querySelector('form')).not.toBeNull())
  let finish!: () => void
  const pending = new Promise<void>(resolve => { finish = resolve })
  const append = vi.spyOn(storage, 'appendNoteDeletion').mockReturnValue(pending)
  button(container, 'Delete note').click()
  await vi.waitFor(() => expect(dialog(container).open).toBe(true))
  dialogButton(container, 'Delete note').click()
  dialogButton(container, 'Delet').click()
  submit(container)
  await nextTick()
  expect(append).toHaveBeenCalledTimes(1)
  expect(dialog(container).textContent).toContain('Deleting…')
  expect(dialogButton(container, 'Cancel').disabled).toBe(true)
  await router.push('/')
  expect(router.currentRoute.value.path).toBe('/library/n/edit')
  finish()
  await vi.waitFor(() => expect(router.currentRoute.value.name).toBe('library'))
})

it('separates annotations on save and allows offline grammar corrections without changing cards', async () => {
  const { container, storage } = await setup()
  await vi.waitFor(() => expect(container.querySelector('form')).not.toBeNull())
  const cards = await storage.readCards()
  const target = container.querySelector('textarea')!
  input(target, 'les Touaregs (m./f. pl.)')
  submit(container)
  await vi.waitFor(() => expect(target.value).toBe('les Touaregs'))
  const fields = Array.from(container.querySelectorAll('select'))
  expect(fields.map(field => field.value)).toEqual(['noun', 'mf', 'pl'])
  const gender = fields[1]!
  gender.value = 'm'
  gender.dispatchEvent(new Event('change', { bubbles: true }))
  await nextTick()
  expect(container.textContent).not.toContain('Saved.')
  submit(container)
  await vi.waitFor(async () => expect((await storage.readNotes())[0]?.grammar?.gender).toBe('m'))
  for (const field of fields) {
    field.value = ''
    field.dispatchEvent(new Event('change', { bubbles: true }))
    await nextTick()
  }
  submit(container)
  await vi.waitFor(async () => expect((await storage.readNotes())[0]).not.toHaveProperty('grammar'))
  expect(await storage.readCards()).toEqual(cards)
})

async function chooseDeck(container: HTMLElement, id: string) {
  const select = container.querySelector('select')!
  select.value = id
  select.dispatchEvent(new Event('change', { bubbles: true }))
  await nextTick()
}

it('captures in a chosen deck, returns to Library and removes tags in Edit', async () => {
  const { storage, container } = await setup('/library', false)
  await storage.appendEvents([
    makeDeckEvent(),
    makeDeckEvent({ id: 'travel', name: 'Travel' }, 'travel'),
    makeDeckEvent({ id: 'other', name: 'Other', baseLanguageCode: 'de' }, 'other'),
  ])
  await router.push('/library/add')
  await vi.waitFor(() => expect(container.querySelector('select')).toBeTruthy())
  await chooseDeck(container, 'travel')
  const [target, meaning] = container.querySelectorAll('textarea')
  input(target!, 'bonjour')
  input(meaning!, 'hello')
  input(container.querySelector<HTMLInputElement>('[name=note-tags]')!, ' greetings ,greetings,day one')
  submit(container)
  await vi.waitFor(() => expect(router.currentRoute.value.name).toBe('library'))
  const [saved] = await storage.readNotes()
  expect(saved).toMatchObject({ deckId: 'travel', tags: ['greetings', 'day one'] })
  await router.push('/library/' + saved!.id + '/edit')
  await vi.waitFor(() => expect(container.textContent).toContain('Deck · Travel'))
  expect(container.querySelector('input[type=checkbox]')).toBeNull()
  expect(container.querySelector('select')!.textContent).not.toContain('Other')
  expect((await storage.readCards()).map(card => card.type).sort()).toEqual(['production', 'recognition'])
  button(container, '×').click()
  await nextTick()
  button(container, '×').click()
  submit(container)
  await vi.waitFor(async () => expect(await storage.readNotes()).toEqual([{ ...saved, tags: [] }]))
})

it('keeps the Add draft and retries after the selected deck is deleted', async () => {
  const { storage, container } = await setup('/library', false)
  const travel = makeDeckEvent({ id: 'travel', name: 'Travel' }, 'travel')
  await storage.appendEvents([
    makeDeckEvent(),
    makeDeckEvent({ id: 'home', name: 'Home' }, 'home'),
    travel,
    makeDeckEvent({ id: 'school', name: 'School' }, 'school'),
  ])
  await router.push('/library/add')
  const original = 'default'
  await vi.waitFor(() => expect(container.querySelector('select')?.value).toBe(original))
  await chooseDeck(container, 'travel')
  const draft = ['salut', 'hi', 'informal', 'book', 'day one']
  const fields = () => [...container.querySelectorAll<HTMLTextAreaElement | HTMLInputElement>('textarea, input[type="text"]')]
  fields().forEach((field, index) => input(field, draft[index]!))
  await storage.appendDeckChange({ kind: 'delete', expected: travel.deck }, 'delete', time)
  const before = await storage.readEvents()
  submit(container)

  await vi.waitFor(() => expect(container.querySelector('[role="alert"]')?.textContent).toContain('That deck is unavailable'))
  expect(await storage.readEvents()).toEqual(before)
  const select = container.querySelector('select')!
  expect(select.value).toBe(original)
  expect([...select.options].map(option => option.value)).not.toContain('travel')
  expect(fields().map(field => field.value)).toEqual(draft)
  expect(button(container, 'Save').matches(':disabled')).toBe(false)
  expect(document.activeElement).toBe(fields()[0])

  await chooseDeck(container, 'school')
  button(container, 'Save').click()
  await vi.waitFor(() => expect(router.currentRoute.value.name).toBe('library'))
  expect(container.querySelector('[role="alert"]')).toBeNull()
  expect(await storage.readNotes()).toMatchObject([{
    deckId: 'school', targetText: 'salut', meaning: 'hi', context: 'informal', source: 'book', tags: ['day one'],
  }])
  expect((await storage.readEvents()).slice(before.length).map(event => event.type))
    .toEqual(['noteAdded', 'cardAdded', 'cardAdded'])
})

it('keeps a comma inside an existing tag and combines pasted, completed and unfinished tags', async () => {
  const { storage, container } = await setup('/library', false)
  await storage.appendEvents([
    makeDeckEvent(),
    ...makeNoteEvents({ note: makeNote({ tags: ['Berlin, Germany'] }), timestamp: time, noteEventId: 'add', cardEventId: 'card' }),
  ])
  await router.push('/library/n/edit')
  await vi.waitFor(() => expect(container.querySelector('[aria-label="Remove Berlin, Germany"]')).toBeTruthy())
  const field = container.querySelector<HTMLInputElement>('[name=note-tags]')!
  input(field, 'City')
  field.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', cancelable: true }))
  await nextTick()
  expect(field.value).toBe('')
  const paste = new Event('paste', { cancelable: true })
  Object.defineProperty(paste, 'clipboardData', { value: { getData: () => 'City, Train\nDay one' } })
  field.dispatchEvent(paste)
  await nextTick()
  input(field, 'Travel')
  submit(container)
  await vi.waitFor(async () => expect((await storage.readNotes())[0]?.tags).toEqual(['Berlin, Germany', 'City', 'Train', 'Day one', 'Travel']))
})
