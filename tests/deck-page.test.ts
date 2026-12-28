// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest'
import { createApp, h, nextTick, shallowRef } from 'vue'
import { RouterView } from 'vue-router'
import { router } from '../src/app/router'
import { servicesKey } from '../src/app/providers'
import { createFsrsScheduler } from '../src/infra/scheduler/fsrs'
import { createMemoryStorage } from '../src/infra/storage/memory'
import { makeDeckEvent, makeNoteEvents } from './fixtures'

let cleanup: () => void
afterEach(() => { cleanup(); vi.restoreAllMocks() })

const time = '2026-03-01T00:00:00.000Z'
const button = (text: string) => [...document.querySelectorAll('button')].find(el => el.textContent?.trim() === text || el.getAttribute('aria-label') === text)!
const click = async (label: string) => { button(label).click(); await nextTick() }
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
  await click('Create deck')
  await enter(' ')
  await click('Save')
  await shown('Enter a deck name.')
  expect(document.activeElement).toBe(document.querySelector('input'))
  await enter(' default ')
  await click('Save')
  await shown('Choose a different deck name.')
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
  await click('Edit Travel')
  expect(button('Save').disabled).toBe(true)
  await enter('Berlin')
  await click('Save')
  await shown('Deck renamed.')
  await click('Delete Berlin')
  expect(document.activeElement).toBe(button('Cancel'))
  await click('Cancel')
  expect(document.activeElement).toBe(button('Delete Berlin'))
  await click('Delete Berlin')
  await click('Delete deck')
  await shown('Deck deleted.')
  expect((await storage.readLibrary()).decks).toEqual([])
  expect(await storage.readEvents()).toHaveLength(3)
})

it('creates decks with both defaults without exposing card defaults', async () => {
  const storage = await setup()
  await click('Create deck')
  expect(document.body.textContent).not.toContain('Card defaults')
  await enter('Travel')
  const [target, base] = document.querySelectorAll('select')
  target!.value = 'de'; target!.dispatchEvent(new Event('change'))
  await nextTick()
  base!.value = 'fr'; base!.dispatchEvent(new Event('change'))
  await nextTick()
  await click('Save')
  await shown('Deck created.')
  expect((await storage.readLibrary()).decks[0]?.cardTypes).toEqual(['recognition', 'production'])
})

it('reloads after a stale delete and protects Default and populated decks', async () => {
  const storage = await setup()
  await storage.appendEvents([makeDeckEvent(), makeDeckEvent({ id: 'travel', name: 'Travel' }, 'travel')])
  await router.push('/library')
  await router.push('/library/decks')
  await shown('Travel')
  expect(button('Edit Default').disabled).toBe(true)
  expect(button('Delete Default').disabled).toBe(true)
  expect(button('Delete Travel').disabled).toBe(false)
  await click('Delete Travel')
  await storage.appendEvents(makeNoteEvents({ note: { deckId: 'travel' } }))
  await click('Delete deck')
  await shown('Reload decks')
  await click('Reload decks')
  await shown('1 Note, 1 Card')
  expect(button('Delete Travel').disabled).toBe(true)
  expect(button('Edit Travel').disabled).toBe(false)
  await click('Edit Travel')
  await enter('Discard')
  await router.push('/library')
  expect((await storage.readLibrary()).decks[1]?.name).toBe('Travel')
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
  expect(document.querySelector('[aria-label="Default"]')?.textContent).toContain('1 Note, 1 Card')
  expect(document.body.textContent).not.toContain('Card defaults')
  await click('Edit Travel')
  await enter('Berlin')
  await click('Save')
  await shown('Deck renamed.')
  const library = await storage.readLibrary()
  expect(library.decks.map(deck => deck.cardTypes)).toEqual([['production'], ['production']])
  expect(library.cards).toHaveLength(3)
})

it.each(['create', 'rename', 'delete'])('guards navigation and unload only during a pending %s (navigation E2)', async action => {
  const storage = await setup()
  const unloadAllowed = () => window.dispatchEvent(new Event('beforeunload', { cancelable: true }))
  if (action === 'create') {
    await click('Create deck')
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
    await click(action === 'rename' ? 'Edit Travel' : 'Delete Travel')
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
  expect(router.currentRoute.value.name).toBe('decks')
  expect(unloadAllowed()).toBe(false)
  finish()
  await shown(action === 'create' ? 'Deck created.' : action === 'rename' ? 'Deck renamed.' : 'Deck deleted.')
  expect(unloadAllowed()).toBe(true)
  await router.push('/library')
  expect(router.currentRoute.value.name).toBe('library')
})
