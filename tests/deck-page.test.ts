// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createApp, h, nextTick, shallowRef } from 'vue'
import { RouterView } from 'vue-router'
import { router } from '../src/app/router'
import { servicesKey } from '../src/app/providers'
import { createFsrsScheduler } from '../src/infra/scheduler/fsrs'
import { createMemoryStorage } from '../src/infra/storage/memory'
import { makeDeckEvent, makeNote, makeNoteEvents } from './fixtures'

let cleanup: () => void
afterEach(() => { cleanup(); vi.restoreAllMocks() })

const time = '2026-03-01T00:00:00.000Z'
function button(text: string) {
  const scope = document.querySelector('dialog[open]') ?? document
  return [...scope.querySelectorAll('button')].find(el => el.textContent?.trim() === text || el.getAttribute('aria-label') === text)!
}
const click = async (label: string) => { button(label).focus(); button(label).click(); await nextTick() }
const shown = (text: string) => vi.waitFor(() => expect(document.body.textContent).toContain(text))
async function enter(name: string) {
  const input = document.querySelector('input')!
  input.value = name
  input.dispatchEvent(new Event('input'))
  await nextTick()
}

async function setup(fail = false) {
  const scheduler = createFsrsScheduler()
  const storage = createMemoryStorage(scheduler)
  let id = 0
  if (fail) {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    vi.spyOn(storage, 'readLibrary').mockRejectedValueOnce(new Error('read'))
  }
  await router.push('/library/decks')
  const container = document.createElement('div')
  document.body.append(container)
  const app = createApp({ render: () => h(RouterView) }).use(router)
  app.provide(servicesKey, shallowRef({ scheduler, storage, clock: { now: () => time }, ids: { generate: () => 'ui-' + ++id } }))
  app.mount(container)
  cleanup = () => { app.unmount(); container.remove() }
  await shown(fail ? 'Retry' : 'No decks yet.')
  return storage
}

it('validates, retries a failed write once, renames, cancels and confirms deletion', async () => {
  const storage = await setup(true)
  expect(document.activeElement).toBe(button('Retry'))
  await click('Retry')
  await shown('No decks yet.')
  await click('New deck')
  await enter(' ')
  await click('Save')
  await shown('Enter a deck name.')
  expect(document.activeElement).toBe(document.querySelector('input'))
  await enter(' Travel ')
  await click('Save')
  const [target, base] = document.querySelectorAll('select')
  expect(document.activeElement).toBe(target)
  for (const select of [target!, base!]) {
    select.value = 'de'
    select.dispatchEvent(new Event('change'))
    await nextTick()
  }
  await click('Save')
  await shown('Choose two different languages.')
  expect(document.activeElement).toBe(base)
  base!.value = 'fr'
  base!.dispatchEvent(new Event('change'))
  await nextTick()
  vi.spyOn(storage, 'appendDeckChange').mockRejectedValueOnce(new Error('write'))
  await click('Save')
  await shown('Try again.')
  await nextTick()
  expect(document.activeElement).toBe(button('Save'))
  expect(document.querySelector('input')?.value).toBe(' Travel ')
  const form = document.querySelector('form')!
  form.requestSubmit()
  form.requestSubmit()
  await shown('German → French · 0 Notes, 0 Cards')
  expect(await storage.readEvents()).toHaveLength(1)
  await click('Rename deck')
  expect(button('Save').disabled).toBe(true)
  const description = document.querySelector('textarea')!
  description.value = ' Guide '
  description.dispatchEvent(new Event('input'))
  await nextTick()
  expect(button('Save').disabled).toBe(false)
  await click('Save')
  await shown('Description saved.')
  expect(document.querySelector('.description')?.textContent).toBe('Guide')
  await click('Rename deck')
  await enter('Berlin')
  await click('Save')
  await shown('Berlin')
  await click('Delete deck')
  expect(document.activeElement).toBe(button('Cancel'))
  await click('Cancel')
  expect(document.activeElement).toBe(button('Delete deck'))
  await click('Delete deck')
  await click('Delete deck')
  await shown('Deck deleted.')
  expect((await storage.readLibrary()).decks).toEqual([])
  expect(await storage.readEvents()).toHaveLength(4)
})

it('creates decks with both defaults without exposing card defaults', async () => {
  const storage = await setup()
  await click('New deck')
  expect(document.body.textContent).not.toContain('Card defaults')
  await enter('Travel')
  const [target, base] = document.querySelectorAll('select')
  target!.value = 'de'; target!.dispatchEvent(new Event('change'))
  await nextTick()
  base!.value = 'fr'; base!.dispatchEvent(new Event('change'))
  await nextTick()
  await click('Save')
  await shown('Deck created.')
  expect(router.currentRoute.value.path).toBe('/library/decks/ui-1')
  expect((await storage.readLibrary()).decks[0]?.cardTypes).toEqual(['recognition', 'production'])
})

it('reloads after a stale delete and protects populated decks', async () => {
  const storage = await setup()
  await storage.appendEvents([makeDeckEvent(), makeDeckEvent({ id: 'travel', name: 'Travel' }, 'travel')])
  await router.push('/library')
  await router.push('/library/decks')
  await shown('Travel')
  await router.push('/library/decks/default')
  await shown('Rename deck')
  expect(button('Rename deck').disabled).toBe(false)
  expect(button('Delete deck').disabled).toBe(false)
  await click('Rename deck')
  await enter(' TRAVEL ')
  await click('Save')
  await shown('Choose a different deck name.')
  await click('Cancel')
  await router.push('/library/decks/travel')
  await shown('Travel')
  expect(button('Delete deck').disabled).toBe(false)
  await click('Delete deck')
  await storage.appendEvents(makeNoteEvents({ note: { deckId: 'travel' } }))
  await click('Delete deck')
  await shown('Reload decks')
  await click('Reload decks')
  await shown('1 Note, 1 Card')
  expect(button('Delete deck').disabled).toBe(true)
  expect(button('Rename deck').disabled).toBe(false)
  await click('Rename deck')
  await enter('Discard')
  await router.push('/library')
  expect((await storage.readLibrary()).decks[1]?.name).toBe('Travel')
})

it('renames and deletes a legacy Default deck, then accepts its name for a new one', async () => {
  const storage = await setup()
  await storage.appendEvent(makeDeckEvent())
  await router.push('/library')
  await router.push('/library/decks/default')
  await shown('Rename deck')
  await click('Rename deck')
  await enter('Travel')
  await click('Save')
  await shown('Deck renamed.')
  expect((await storage.readLibrary()).decks).toMatchObject([{ id: 'default', name: 'Travel' }])
  await vi.waitFor(() => expect(document.activeElement).toBe(button('Rename deck')))
  await click('Delete deck')
  await click('Delete deck')
  await shown('Deck deleted.')
  await click('New deck')
  await enter('Default')
  for (const [index, select] of document.querySelectorAll('select').entries()) {
    select.value = index ? 'fr' : 'de'
    select.dispatchEvent(new Event('change'))
    await nextTick()
  }
  await click('Save')
  await shown('Deck created.')
  expect((await storage.readLibrary()).decks).toMatchObject([{ id: expect.stringMatching(/^ui-/), name: 'Default' }])
})

it('counts cards by their notes and preserves stored defaults when renaming', async () => {
  const storage = await setup()
  await storage.appendEvents([
    makeDeckEvent({ cardTypes: ['production'] }),
    makeDeckEvent({ id: 'travel', name: 'Travel', cardTypes: ['production'] }, 'travel'),
    ...makeNoteEvents(),
    ...makeNoteEvents({ note: { id: 'travel-note', deckId: 'travel' }, card: { id: 'travel-card' }, noteEventId: '3', cardEventId: '4' }),
    { id: '5', timestamp: time, schemaVersion: 1, type: 'cardAdded', card: { id: 'travel-card-2', schemaVersion: 2, noteId: 'travel-note', type: 'production' } },
  ])
  await router.push('/library')
  await router.push('/library/decks')
  await shown('1 Note, 2 Cards')
  expect(document.querySelector('a[href$="/decks/default"]')?.textContent).toContain('1 Note, 1 Card')
  await router.push('/library/decks/travel')
  await shown('Rename deck')
  expect(document.body.textContent).not.toContain('Card defaults')
  await click('Rename deck')
  await enter('Berlin')
  await click('Save')
  await shown('Berlin')
  const library = await storage.readLibrary()
  expect(library.decks.map(deck => deck.cardTypes)).toEqual([['production'], ['production']])
  expect(library.cards).toHaveLength(3)
})

it.each(['create', 'rename', 'delete'])('guards navigation and unload only during a pending %s (navigation E2)', async action => {
  const storage = await setup()
  const unloadAllowed = () => window.dispatchEvent(new Event('beforeunload', { cancelable: true }))
  if (action === 'create') {
    await click('New deck')
    await enter('Travel')
    for (const [index, select] of document.querySelectorAll('select').entries()) {
      select.value = index ? 'fr' : 'de'
      select.dispatchEvent(new Event('change'))
      await nextTick()
    }
  } else {
    await storage.appendEvent(makeDeckEvent({ id: 'travel', name: 'Travel' }))
    await router.push('/library')
    await router.push('/library/decks')
    await shown('Travel')
    await router.push('/library/decks/travel')
    await shown('Rename deck')
    await click(action === 'rename' ? 'Rename deck' : 'Delete deck')
    if (action === 'rename') await enter('Berlin')
  }
  expect(unloadAllowed()).toBe(true)
  let finish!: () => void
  const pending = new Promise<void>(resolve => { finish = resolve })
  const append = storage.appendDeckChange.bind(storage)
  vi.spyOn(storage, 'appendDeckChange').mockImplementationOnce(async (...args) => {
    await pending
    return append(...args)
  })
  await click(action === 'delete' ? 'Delete deck' : 'Save')
  await router.push('/library')
  expect(router.currentRoute.value.name).toBe(action === 'create' ? 'decks' : 'deck')
  expect(unloadAllowed()).toBe(false)
  finish()
  await shown(action === 'create' ? 'Deck created.' : action === 'rename' ? 'Deck renamed.' : 'Deck deleted.')
  expect(unloadAllowed()).toBe(true)
  await router.push('/library')
  expect(router.currentRoute.value.name).toBe('library')
})

it('offers a safe return for a missing deck and does not redirect capture into another deck', async () => {
  const storage = await setup()
  await storage.appendEvent(makeDeckEvent())
  await router.push('/library/decks/missing')
  await shown('This deck is unavailable.')
  expect(document.querySelector('a')?.getAttribute('href')).toContain('#/library/decks')
  await router.push('/library/add?fromDeck=missing')
  await shown('This deck is unavailable.')
  expect(document.querySelector('form')).toBeNull()
  expect(document.querySelector('a')?.getAttribute('href')).toMatch(/#\/library$/)
})

it('selects the originating deck and returns there even if the draft destination changes', async () => {
  const storage = await setup()
  await storage.appendEvents([makeDeckEvent(), makeDeckEvent({ id: 'travel', name: 'Travel' }, 'travel')])
  await router.push('/library/add?fromDeck=travel')
  await shown('Travel')
  const select = document.querySelector<HTMLSelectElement>('.deck select')!
  expect(select.value).toBe('travel')
  select.value = 'default'
  select.dispatchEvent(new Event('change'))
  await nextTick()
  await click('Cancel')
  await shown('Rename deck')
  expect(router.currentRoute.value.path).toBe('/library/decks/travel')
})

describe('a note with the ID decks and a deck with the ID edit', () => {
  const note = makeNoteEvents({ note: makeNote({ id: 'decks', targetText: 'colliding note' }) })
  const deck = makeDeckEvent({ id: 'edit', name: 'Colliding deck' }, 'edit-deck')
  const shownNote = () => vi.waitFor(() => expect(document.querySelector('textarea')?.value).toBe('colliding note'))

  it('opens each from its own address and changes neither', async () => {
    const storage = await setup()
    await storage.appendEvents([makeDeckEvent(), ...note, deck])
    const before = await storage.readEvents()
    await router.push(router.resolve({ name: 'note-edit', params: { noteId: 'decks' } }).fullPath)
    await shownNote()
    await router.push(router.resolve({ name: 'deck', params: { deckId: 'edit' } }).fullPath)
    await shown('Rename deck')
    expect(router.currentRoute.value).toMatchObject({ name: 'deck', params: { deckId: 'edit' } })
    expect(await storage.readEvents()).toEqual(before)
  })

  it('opens the note from the shared earlier address when the deck is missing', async () => {
    const storage = await setup()
    await storage.appendEvents([makeDeckEvent(), ...note])
    await router.push('/library/decks/edit?fromDeck=default')
    await shownNote()
    expect(router.currentRoute.value.fullPath).toBe('/library/notes/decks/edit?fromDeck=default')
  })

  it('reports an unavailable deck at the shared address without either record, and at other deck addresses', async () => {
    const storage = await setup()
    await router.push('/library/decks/edit')
    await shown('This deck is unavailable.')
    await storage.appendEvents([makeDeckEvent(), ...note])
    await router.push('/library/decks/missing')
    await shown('This deck is unavailable.')
    expect(router.currentRoute.value.path).toBe('/library/decks/missing')
  })
})
