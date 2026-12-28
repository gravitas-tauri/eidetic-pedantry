// @vitest-environment jsdom
import { makeCard, makeDeckEvent, makeNote } from './fixtures'
import { afterEach, expect, it, vi } from 'vitest'
import { createApp, h, shallowRef } from 'vue'
import { RouterView } from 'vue-router'
import { router } from '../src/app/router'
import { servicesKey } from '../src/app/providers'
import { createFsrsScheduler } from '../src/infra/scheduler/fsrs'
import { createMemoryStorage } from '../src/infra/storage/memory'

const note = makeNote()
const time = '2026-01-01T12:00:00.000Z'
let cleanup: (() => void) | undefined
afterEach(() => { cleanup?.(); cleanup = undefined; vi.restoreAllMocks() })

async function setup(path = '/library') {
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
  expect(container.querySelector('[role="status"]:not(.visually-hidden)')?.textContent).toContain('Loading notes')
  await vi.waitFor(() => expect(container.textContent).toContain('No notes yet'))
})

it('reports read failures and retries without showing an empty list', async () => {
  const { container, storage } = await setup('/')
  // Let Study finish reading its material before failing the Library read.
  await vi.waitFor(() => expect(container.querySelector('#session-size')).not.toBeNull())
  const failure = new Error('private storage detail')
  vi.spyOn(storage, 'readLibrary').mockRejectedValueOnce(failure)
  const report = vi.spyOn(console, 'error').mockImplementation(() => {})
  await router.push('/library')
  await vi.waitFor(() => expect(container.querySelector('[role="alert"]')?.textContent).toContain('Could not load'))
  expect(container.textContent).not.toContain('No notes yet')
  expect(container.textContent).not.toContain('private storage detail')
  expect(report).toHaveBeenCalledWith('[Load notes]', failure)
  container.querySelector('button')!.click()
  await vi.waitFor(() => expect(container.textContent).toContain('No notes yet'))
  await vi.waitFor(() => expect(document.activeElement?.textContent?.trim()).toBe('No notes yet.'))
})

it.each(['front', 'back', 'context', 'source', 'language'])('confirms before discarding a capture draft containing only %s', async (field) => {
  const { container } = await setup('/library/add')
  await vi.waitFor(() => expect(container.querySelector('form')).not.toBeNull())
  const element = field === 'language'
    ? container.querySelector('select')!
    : field === 'source'
      ? container.querySelector<HTMLInputElement>('form input')!
      : container.querySelectorAll('textarea')[{ front: 0, back: 1, context: 2 }[field as 'front' | 'back' | 'context']]!
  element.value = field === 'language' ? 'fr' : 'draft'
  element.dispatchEvent(new Event(field === 'language' ? 'change' : 'input', { bubbles: true }))
  const confirm = vi.spyOn(window, 'confirm').mockReturnValueOnce(false).mockReturnValueOnce(true)
  await router.push({ name: 'library' })
  await vi.waitFor(() => expect(confirm).toHaveBeenCalledTimes(1))
  expect(router.currentRoute.value.name).toBe('note-add')
  expect(element.value).toBe(field === 'language' ? 'fr' : 'draft')
  await router.push({ name: 'library' })
  await vi.waitFor(() => expect(router.currentRoute.value.name).toBe('library'))
  expect(confirm).toHaveBeenCalledTimes(2)
})

const second = makeNote({ id: 'm', targetText: 'merci', meaning: 'thank you' })
const card = (id: string, noteId: string) => ({ id: `card-${id}`, schemaVersion: 1 as const, timestamp: time, type: 'cardAdded' as const, card: makeCard({ id, noteId }) })
async function seed(storage: Awaited<ReturnType<typeof setup>>['storage']) {
  await storage.appendEvents([makeDeckEvent(), { id: 'add', schemaVersion: 1, timestamp: time, type: 'noteAdded', note }])
  await storage.appendEvent(card('c1', 'n'))
  await storage.appendEvent({ id: 'add-m', schemaVersion: 1, timestamp: time, type: 'noteAdded', note: second })
  await storage.appendEvent(card('c2', 'm'))
  await storage.appendEvent(card('c3', 'm'))
}
const dialog = (container: HTMLElement) => container.querySelector('dialog')!
const buttonIn = (element: Element, label: string) => [...element.querySelectorAll('button')].find(item => item.textContent?.trim() === label)!

it('lists each note with its back and card count, and links to its edit page (J1.3)', async () => {
  const { container, storage } = await setup('/')
  await seed(storage)
  await router.push({ name: 'library' })
  await vi.waitFor(() => expect(container.textContent).toContain('2 notes'))
  const rows = [...container.querySelectorAll('li')].map(row => row.textContent?.replace(/\s+/g, ' ').trim())
  expect(rows).toEqual(['bonjourhello 1 card', 'mercithank you 2 cards'])
  expect(container.querySelectorAll('li [aria-label^="Edit "] svg[aria-hidden="true"]')).toHaveLength(2)
  expect(container.querySelectorAll('li [aria-label^="Delete "] svg[aria-hidden="true"]')).toHaveLength(2)
  const edit = container.querySelector<HTMLAnchorElement>('a[aria-label="Edit bonjour"]')!
  expect(edit.getAttribute('href')).toBe('#/library/n/edit')
  edit.click()
  await vi.waitFor(() => expect(container.querySelector('form')).not.toBeNull())
})

it('deletes from the list in a dialog, keeping the place and announcing it (J3, E5)', async () => {
  const { container, storage } = await setup('/')
  await seed(storage)
  await router.push({ name: 'library' })
  await vi.waitFor(() => expect(container.textContent).toContain('2 notes'))
  const remove = container.querySelector<HTMLButtonElement>('button[aria-label="Delete bonjour"]')!
  remove.focus()
  remove.click()
  await vi.waitFor(() => expect(dialog(container).open).toBe(true))
  expect(dialog(container).textContent).toContain('bonjour')
  expect(dialog(container).textContent).toContain('This deletes the note and its 1 card.')
  expect(document.activeElement).toBe(buttonIn(dialog(container), 'Cancel'))

  dialog(container).dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
  await vi.waitFor(() => expect(dialog(container).open).toBe(false))
  expect(document.activeElement).toBe(remove)
  expect(await storage.readNotes()).toHaveLength(2)

  remove.click()
  await vi.waitFor(() => expect(dialog(container).open).toBe(true))
  buttonIn(dialog(container), 'Delete note').click()
  await vi.waitFor(() => expect(container.textContent).toContain('1 note'))
  expect(dialog(container).open).toBe(false)
  expect(container.textContent).not.toContain('bonjour')
  expect(container.querySelector('.visually-hidden[role="status"]')?.textContent?.trim()).toBe('Note deleted')
  expect(document.activeElement).toBe(container.querySelector('a[aria-label="Edit merci"]'))
  expect((await storage.readNotes()).map(item => item.id)).toEqual(['m'])
  const events = await storage.readEvents()
  expect(events).toContainEqual(card('c1', 'n'))
  expect(events[events.length - 1]).toMatchObject({ type: 'noteDeleted', noteId: 'n' })
})

async function openFilteredDeletion(remainingMatches: number) {
  const { container, storage } = await setup('/')
  await seed(storage)
  for (const targetText of ['merci beaucoup', 'mille mercis'].slice(0, remainingMatches)) {
    await storage.appendEvent({
      id: `add-${targetText}`, schemaVersion: 1, timestamp: time, type: 'noteAdded',
      note: makeNote({ id: targetText, targetText, meaning: 'many thanks' }),
    })
  }
  await router.push('/library')
  await vi.waitFor(() => expect(container.querySelectorAll('li')).toHaveLength(2 + remainingMatches))
  const search = container.querySelector('input')!
  search.value = 'thank'
  search.dispatchEvent(new Event('input'))
  await vi.waitFor(() => expect(container.querySelectorAll('li')).toHaveLength(1 + remainingMatches))
  container.querySelector<HTMLButtonElement>('[aria-label="Delete merci"]')!.click()
  await vi.waitFor(() => expect(dialog(container).open).toBe(true))
  return { container, storage }
}

it.each(['delete', 'stale reload'])('focuses the next visible match after %s with a hidden leading note', async outcome => {
  // The full list index would skip merci beaucoup and focus mille mercis.
  const { container, storage } = await openFilteredDeletion(2)
  if (outcome === 'stale reload') {
    await storage.appendNoteEdit(second, { ...second, meaning: 'cheers' }, 'other', time)
  }
  buttonIn(dialog(container), 'Delete note').click()
  if (outcome === 'stale reload') {
    await vi.waitFor(() => expect(dialog(container).textContent).toContain('Nothing was deleted'))
    buttonIn(dialog(container), 'Cancel').click()
  }
  await vi.waitFor(() => expect(document.activeElement?.getAttribute('aria-label')).toBe('Edit merci beaucoup'))
  expect(container.querySelector('input')?.value).toBe('thank')
  expect(container.querySelectorAll('li')).toHaveLength(2)
  expect(container.querySelector('[aria-label="Edit merci"]')).toBeNull()
  expect(container.querySelector('[aria-label="Edit bonjour"]')).toBeNull()
  expect(await storage.readNotes()).toHaveLength(outcome === 'delete' ? 3 : 4)
})

it('focuses the count after deleting the only match while a hidden note remains', async () => {
  const { container, storage } = await openFilteredDeletion(0)
  buttonIn(dialog(container), 'Delete note').click()
  await vi.waitFor(() => expect(document.activeElement?.textContent?.trim()).toBe('No matching notes. 0 of 1 note'))
  expect(document.activeElement?.getAttribute('role')).toBe('status')
  expect(container.querySelector('li')).toBeNull()
  expect(container.querySelector('input')?.value).toBe('thank')
  expect(await storage.readNotes()).toEqual([note])
})

it('reports a stale delete in the dialog and reloads the list on cancel (E6)', async () => {
  const { container, storage } = await setup('/')
  await seed(storage)
  await router.push({ name: 'library' })
  await vi.waitFor(() => expect(container.textContent).toContain('2 notes'))
  container.querySelector<HTMLButtonElement>('button[aria-label="Delete merci"]')!.click()
  await vi.waitFor(() => expect(dialog(container).open).toBe(true))
  await storage.appendNoteEdit(second, { ...second, meaning: 'thanks' }, 'other', time)
  buttonIn(dialog(container), 'Delete note').click()
  await vi.waitFor(() => expect(dialog(container).textContent).toContain('changed or was deleted elsewhere. Nothing was deleted.'))
  expect(buttonIn(dialog(container), 'Delete note').disabled).toBe(true)
  buttonIn(dialog(container), 'Cancel').click()
  await vi.waitFor(() => expect(container.textContent).toContain('thanks 2 cards'))
  await vi.waitFor(() => expect(document.activeElement).toBe(container.querySelector('button[aria-label="Delete merci"]')))
  expect(await storage.readNotes()).toHaveLength(2)
})

it('moves focus to the nearest row when a note deleted elsewhere is gone after reloading (E6)', async () => {
  const { container, storage } = await setup('/')
  await seed(storage)
  await router.push({ name: 'library' })
  await vi.waitFor(() => expect(container.textContent).toContain('2 notes'))
  container.querySelector<HTMLButtonElement>('button[aria-label="Delete bonjour"]')!.click()
  await vi.waitFor(() => expect(dialog(container).open).toBe(true))
  await storage.appendNoteDeletion(note, 'elsewhere', time)
  buttonIn(dialog(container), 'Delete note').click()
  await vi.waitFor(() => expect(dialog(container).textContent).toContain('changed or was deleted elsewhere'))
  buttonIn(dialog(container), 'Cancel').click()
  await vi.waitFor(() => expect(container.textContent).toContain('1 note'))
  await vi.waitFor(() => expect(document.activeElement).toBe(container.querySelector('a[aria-label="Edit merci"]')))
})

it('announces a deletion made on the edit page when returning to the list', async () => {
  const { container, storage } = await setup('/')
  await seed(storage)
  await router.push('/library/n/edit')
  await vi.waitFor(() => expect(container.querySelector('form')).not.toBeNull())
  buttonIn(container, 'Delete note').click()
  await vi.waitFor(() => expect(dialog(container).open).toBe(true))
  buttonIn(dialog(container), 'Delete note').click()
  await vi.waitFor(() => expect(router.currentRoute.value.name).toBe('library'))
  await vi.waitFor(() => expect(container.textContent).toContain('1 note'))
  expect(container.querySelector('.visually-hidden[role="status"]')?.textContent?.trim()).toBe('Note deleted')
})

it('stays on the Library while a deletion is pending, so a failure can be seen and retried (E2, E6)', async () => {
  const { container, storage } = await setup('/')
  await seed(storage)
  await router.push({ name: 'library' })
  await vi.waitFor(() => expect(container.textContent).toContain('2 notes'))
  vi.spyOn(console, 'error').mockImplementation(() => {})
  let fail!: (reason: Error) => void
  vi.spyOn(storage, 'appendNoteDeletion').mockReturnValueOnce(new Promise<void>((_resolve, reject) => { fail = reject }))
  container.querySelector<HTMLButtonElement>('button[aria-label="Delete bonjour"]')!.click()
  await vi.waitFor(() => expect(dialog(container).open).toBe(true))
  buttonIn(dialog(container), 'Delete note').click()
  await vi.waitFor(() => expect(dialog(container).textContent).toContain('Deleting…'))

  await router.push('/')
  expect(router.currentRoute.value.name).toBe('library')
  const unload = new Event('beforeunload', { cancelable: true })
  window.dispatchEvent(unload)
  expect(unload.defaultPrevented).toBe(true)

  fail(new Error('disk'))
  await vi.waitFor(() => expect(dialog(container).textContent).toContain('Could not delete your note. Nothing was deleted.'))
  expect(dialog(container).open).toBe(true)
  buttonIn(dialog(container), 'Delete note').click()
  await vi.waitFor(() => expect(container.textContent).toContain('1 note'))
  await router.push('/')
  expect(router.currentRoute.value.name).toBe('study')
})

it('combines Library filters and restores rows and search focus on clear', async () => {
  const { container, storage } = await setup('/')
  await seed(storage)
  await storage.appendEvent(makeDeckEvent({ id: 'travel', name: 'Travel', targetLanguageCode: 'de' }, 'travel'))
  await storage.appendEvent({
    id: 'add-de', schemaVersion: 1, timestamp: time, type: 'noteAdded',
    note: makeNote({ id: 'de', deckId: 'travel', targetText: 'hallo', tags: ['greetings'] }),
  })
  await router.push('/library')
  await vi.waitFor(() => expect(container.textContent).toContain('3 notes'))
  const search = container.querySelector('input')!
  const clear = container.querySelector<HTMLButtonElement>('button[aria-label="Clear filters"]')!
  expect(clear.disabled).toBe(true)
  expect(container.querySelector('label svg[aria-hidden="true"]')).not.toBeNull()
  const [deck, tag, language] = container.querySelectorAll('select')
  function choose(control: HTMLSelectElement, value: string) {
    control.value = value
    control.dispatchEvent(new Event('change'))
  }
  search.value = ' HEL '
  search.dispatchEvent(new Event('input'))
  await vi.waitFor(() => expect(container.querySelectorAll('li')).toHaveLength(2))
  expect(clear.disabled).toBe(false)
  choose(tag!, 'greetings')
  await vi.waitFor(() => expect(container.querySelectorAll('li')).toHaveLength(1))
  expect(container.querySelector('li')?.textContent).toContain('hallo')
  choose(deck!, note.deckId)
  await vi.waitFor(() => expect(container.textContent).toContain('No matching notes.'))
  choose(deck!, 'travel')
  choose(language!, 'fr')
  await vi.waitFor(() => expect(container.querySelector('li')).toBeNull())
  choose(language!, 'de')
  await vi.waitFor(() => expect(container.querySelector('[data-edit]')?.getAttribute('href')).toContain('/de/edit'))
  clear.click()
  await vi.waitFor(() => expect(container.querySelectorAll('li')).toHaveLength(3))
  expect(document.activeElement).toBe(search)
  expect(search.value).toBe('')
  expect(clear.disabled).toBe(true)
  choose(tag!, 'greetings')
  await vi.waitFor(() => expect(clear.disabled).toBe(false))
})
