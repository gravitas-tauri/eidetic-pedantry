// @vitest-environment jsdom
import type { Lexicon } from '../src/core/ports/Lexicon'
import { makeDeckEvent, makeNoteEvents, makeLexeme } from './fixtures'
import { afterEach, expect, it, vi } from 'vitest'
import { createApp, h, nextTick, shallowRef } from 'vue'
import { RouterView } from 'vue-router'
import { router } from '../src/app/router'
import { servicesKey } from '../src/app/providers'
import { createFsrsScheduler } from '../src/infra/scheduler/fsrs'
import { createMemoryStorage } from '../src/infra/storage/memory'

let cleanup: (() => void) | undefined
afterEach(() => { cleanup?.(); cleanup = undefined; vi.restoreAllMocks() })

async function setup(lexicon?: Lexicon) {
  const scheduler = createFsrsScheduler()
  const storage = createMemoryStorage(scheduler)
  let id = 0
  const services = { scheduler, storage, lexicon, clock: { now: () => '2026-01-01T12:00:00.000Z' }, ids: { generate: () => `id-${String(++id).padStart(4, '0')}` } }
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
  await selectFile(container, 'target,base\nbonjour,hello\n,missing')
  expect(container.textContent).toContain('1 problem row')
  expect(await storage.readNotes()).toHaveLength(0)
  const language = container.querySelectorAll<HTMLSelectElement>('.panel select')[1]!
  language.value = 'fr'
  language.dispatchEvent(new Event('change', { bubbles: true }))
  await nextTick()
  const baseLanguage = container.querySelectorAll<HTMLSelectElement>('.panel select')[2]!
  baseLanguage.value = 'en'
  baseLanguage.dispatchEvent(new Event('change', { bubbles: true }))
  await nextTick()
  const save = container.querySelector('button')!
  expect(save.disabled).toBe(true)
  save.click()
  expect(await storage.readNotes()).toHaveLength(0)
})

it('adds unique import tags and saves only the most complete grammar', async () => {
  const { container, storage } = await setup()
  await selectFile(container, 'de,en,pos\nanfangen,to begin,verb\nanfangen,to begin,verb.separable')
  const tags = container.querySelector('textarea')!
  tags.value = 'Course Y, Module X\nCourse Y'
  tags.dispatchEvent(new Event('input'))
  await nextTick()
  expect(container.textContent).toContain('Removed row 2')
  container.querySelector<HTMLButtonElement>('button.button-primary')!.click()
  await vi.waitFor(async () => expect(await storage.readNotes()).toMatchObject([{
    tags: ['Course Y', 'Module X'], grammar: { pos: 'verb', separable: 'yes' },
  }]))
})

it('chooses card types for a new named deck and retains them after a failed save', async () => {
  const { container, storage } = await setup()
  vi.spyOn(console, 'error').mockImplementation(() => {})
  vi.spyOn(storage, 'appendEvents').mockRejectedValueOnce(new Error('failed'))
  await selectFile(container, 'fr,en\nbonjour,hello')
  const destination = container.querySelector<HTMLSelectElement>('select[aria-label="Deck"]')!
  destination.value = ''
  destination.dispatchEvent(new Event('change', { bubbles: true }))
  await nextTick()
  await vi.waitFor(() => expect(destination.disabled).toBe(false))
  await vi.waitFor(() => expect(container.querySelector('input[value="recognition"]')).not.toBeNull())
  const name = container.querySelector<HTMLInputElement>('input[aria-describedby="deck-name-help"]')!
  name.value = 'Travel'
  name.dispatchEvent(new Event('input', { bubbles: true }))
  const recognition = container.querySelector<HTMLInputElement>('input[value="recognition"]')!
  const production = container.querySelector<HTMLInputElement>('input[value="production"]')!
  expect(recognition.checked && production.checked).toBe(true)
  recognition.click()
  await nextTick()
  production.click()
  await nextTick()
  const button = [...container.querySelectorAll('button')].find(item => item.textContent?.includes('Import 1 notes'))!
  expect(button.disabled).toBe(true)
  production.click()
  await nextTick()
  button.click()
  await vi.waitFor(() => expect(container.textContent).toContain('Could not import notes'))
  expect(await storage.readNotes()).toHaveLength(0)
  expect(container.querySelector<HTMLInputElement>('input[value="production"]')!.checked).toBe(true)
  container.querySelector<HTMLButtonElement>('.button-primary')!.click()
  await vi.waitFor(() => expect(container.textContent).toContain('Added 1 notes'))
  expect((await storage.readCards()).map(card => card.type)).toEqual(['production'])
  expect((await storage.readLibrary()).decks.find(deck => deck.name === 'Travel')?.cardTypes).toEqual(['production'])
})

it('keeps existing deck imports recognition-only', async () => {
  const { container, storage } = await setup()
  await storage.appendEvents([makeDeckEvent({ cardTypes: ['production'] })])
  await selectFile(container, 'fr,en\nbonjour,hello')
  expect(container.querySelector('input[value="production"]')).toBeNull()
  container.querySelector<HTMLButtonElement>('.button-primary')!.click()
  await vi.waitFor(() => expect(container.textContent).toContain('Added 1 notes'))
  expect((await storage.readCards()).map(card => card.type)).toEqual(['recognition'])
})

it('persists selected card types when creating Default through import', async () => {
  const { container, storage } = await setup()
  await selectFile(container, 'fr,en\nbonjour,hello')
  const recognition = container.querySelector<HTMLInputElement>('input[value="recognition"]')!
  expect(recognition.closest('label')?.classList.contains('check-choice')).toBe(true)
  recognition.click()
  await nextTick()
  container.querySelector<HTMLButtonElement>('.button-primary')!.click()
  await vi.waitFor(() => expect(container.textContent).toContain('Added 1 notes'))
  expect((await storage.readCards()).map(card => card.type)).toEqual(['production'])
  expect((await storage.readLibrary()).decks[0]?.cardTypes).toEqual(['production'])
})

it('refreshes the preview if Default is created in another window', async () => {
  const { container, storage } = await setup()
  await selectFile(container, 'fr,en\nbonjour,hello')
  container.querySelector<HTMLInputElement>('input[value="recognition"]')!.click()
  await nextTick()
  await storage.appendEvent(makeDeckEvent({ cardTypes: ['production'] }))
  container.querySelector<HTMLButtonElement>('.button-primary')!.click()
  await vi.waitFor(() => expect(container.textContent).toContain('Deck unavailable'))
  expect(await storage.readNotes()).toHaveLength(0)
  expect(container.querySelector('input[value="production"]')).toBeNull()
  container.querySelector<HTMLButtonElement>('.button-primary')!.click()
  await vi.waitFor(() => expect(container.textContent).toContain('Added 1 notes'))
  expect((await storage.readCards()).map(card => card.type)).toEqual(['recognition'])
  expect((await storage.readLibrary()).decks[0]?.cardTypes).toEqual(['production'])
})

it('retains the preview after a failed save and permits retry', async () => {
  const { container, storage } = await setup()
  vi.spyOn(console, 'error').mockImplementation(() => {})
  vi.spyOn(storage, 'appendEvents').mockRejectedValueOnce(new Error('private'))
  await selectFile(container, 'target,base\na,b')
  const language = container.querySelectorAll<HTMLSelectElement>('.panel select')[1]!
  language.value = 'fr'
  language.dispatchEvent(new Event('change', { bubbles: true }))
  await nextTick()
  const baseLanguage = container.querySelectorAll<HTMLSelectElement>('.panel select')[2]!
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
  const bytes = new TextEncoder().encode('target,base\nold,old')
  Object.defineProperty(input, 'files', { configurable: true, value: [{ arrayBuffer: async () => bytes.buffer }] })
  input.dispatchEvent(new Event('change', { bubbles: true }))
  await vi.waitFor(() => expect(container.textContent).toContain('Could not load notes'))
  expect(container.textContent).toContain('Try again')

  input = container.querySelector('input[type=file]')!
  Object.defineProperty(input, 'files', { configurable: true, value: [{ arrayBuffer: async () => { throw new Error('read failed') } }] })
  input.dispatchEvent(new Event('change', { bubbles: true }))
  await vi.waitFor(() => expect(container.textContent).toContain('Could not read the file'))
  expect(container.textContent).not.toContain('Try again')

  await selectFile(container, 'target,base\nnew,new')
  const language = container.querySelectorAll<HTMLSelectElement>('.panel select')[1]!
  language.value = 'fr'
  language.dispatchEvent(new Event('change', { bubbles: true }))
  await nextTick()
  const baseLanguage = container.querySelectorAll<HTMLSelectElement>('.panel select')[2]!
  baseLanguage.value = 'en'
  baseLanguage.dispatchEvent(new Event('change', { bubbles: true }))
  await vi.waitFor(() => expect(container.querySelector('button')!.disabled).toBe(false))
  container.querySelector('button')!.click()
  await vi.waitFor(() => expect(container.textContent).toContain('Added 1 notes'))
  expect((await storage.readNotes())[0]!.targetText).toBe('new')
})

it('recalculates the preview if another window chooses a deck language', async () => {
  const { container, storage } = await setup()
  await selectFile(container, 'target,base\na,b')
  const language = container.querySelectorAll<HTMLSelectElement>('.panel select')[1]!
  language.value = 'fr'
  language.dispatchEvent(new Event('change', { bubbles: true }))
  await nextTick()
  const baseLanguage = container.querySelectorAll<HTMLSelectElement>('.panel select')[2]!
  baseLanguage.value = 'en'
  baseLanguage.dispatchEvent(new Event('change', { bubbles: true }))
  await storage.appendEvent(makeDeckEvent({ targetLanguageCode: 'de' }, 'outside', '2026-01-01T12:00:00.000Z'))
  await vi.waitFor(() => expect(container.querySelector('button')!.disabled).toBe(false))
  container.querySelector('button')!.click()
  await vi.waitFor(() => expect(container.textContent).toContain('Deck unavailable'))
  expect(container.textContent).toContain('Target language: German')
  expect(await storage.readNotes()).toHaveLength(0)
  container.querySelector('button')!.click()
  await vi.waitFor(() => expect(container.textContent).toContain('Added 1 notes'))
  expect((await storage.readLibrary()).decks[0]!.targetLanguageCode).toBe('de')
})

it('preserves refresh errors after a deck language conflict and allows retry', async () => {
  const { container, storage } = await setup()
  vi.spyOn(console, 'error').mockImplementation(() => {})
  await selectFile(container, 'target,base\na,b')
  const language = container.querySelectorAll<HTMLSelectElement>('.panel select')[1]!
  language.value = 'fr'
  language.dispatchEvent(new Event('change', { bubbles: true }))
  await nextTick()
  const baseLanguage = container.querySelectorAll<HTMLSelectElement>('.panel select')[2]!
  baseLanguage.value = 'en'
  baseLanguage.dispatchEvent(new Event('change', { bubbles: true }))
  await storage.appendEvent(makeDeckEvent({ targetLanguageCode: 'de' }, 'outside', '2026-01-01T12:00:00.000Z'))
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

async function linkingPage(text = 'oasis,water', language = 'fr') {
  const candidates = vi.fn<Lexicon['candidates']>().mockResolvedValue({
    kind: 'ok', version: '2026-10-01', value: [makeLexeme()],
  })
  const { storage, container } = await setup({ candidates, manifest: vi.fn(), currentManifest: vi.fn(), lexeme: vi.fn() })
  await storage.appendEvent(makeDeckEvent({ targetLanguageCode: language }))
  await selectFile(container, 'target,base\n' + text)
  const checkbox = container.querySelector<HTMLInputElement>('.link-option [type=checkbox]')!
  const save = container.querySelector('button')!
  return { checkbox, save, container, storage, candidates }
}

it('only checks eligible words and keeps conflicting hints for confirmation', async () => {
  const { checkbox, save, container, storage, candidates } = await linkingPage(
    'oasis,water\noasis,water\noasis,place\noasis (m.),gender\noasis (adj.),pos\nune grande oasis,phrase',
  )
  expect(checkbox.checked).toBe(false)
  expect(candidates).not.toHaveBeenCalled()
  checkbox.click()
  await nextTick()
  expect(save.disabled).toBe(true)
  await vi.waitFor(() => expect(container.textContent).toContain('2 need confirmation'))
  expect(container.textContent).toContain('2 will be linked')
  expect(candidates).toHaveBeenCalledTimes(4)
  expect(storage.readImportLexicon().checks.size).toBe(0)
  save.click()
  save.click()
  await vi.waitFor(() => expect(container.textContent).toContain('5 notes added, 2 linked'))
  expect(document.activeElement?.textContent).toContain('View notes')
  const { notes, links, cards } = await storage.readLibrary()
  expect(cards).toHaveLength(5)
  expect(links.size).toBe(2)
  for (const note of notes.slice(0, 2)) {
    expect(links.get(note.id)).toMatchObject({ type: 'noteLinked', via: 'import', side: 'target' })
  }
  const { saved, checks } = storage.readImportLexicon()
  expect(saved.size).toBe(1)
  for (const note of notes.slice(2, 4)) {
    expect(links.has(note.id)).toBe(false)
    expect(checks.get(note.id)?.candidates).toEqual([makeLexeme()])
  }
})

it('discards late replies, recovers from lookup failure and allows cancellation after success', async () => {
  const { checkbox, save, candidates, container, storage } = await linkingPage()
  let reject!: (error: Error) => void
  candidates.mockImplementationOnce(() => new Promise((_, fail) => { reject = fail }))
    .mockResolvedValueOnce({ kind: 'unavailable' })
  checkbox.click()
  await nextTick()
  checkbox.click()
  await nextTick()
  expect(save.disabled).toBe(false)
  checkbox.click()
  await vi.waitFor(() => expect(container.textContent).toContain('Could not check words'))
  expect(checkbox.checked).toBe(false)
  expect(save.disabled).toBe(false)
  checkbox.click()
  await vi.waitFor(() => expect(container.textContent).toContain('1 will be linked'))
  reject(new Error('stale'))
  await nextTick()
  await nextTick()
  expect(checkbox.checked).toBe(true)
  checkbox.click()
  await nextTick()
  expect(container.textContent).not.toContain('will be linked')
  save.click()
  await vi.waitFor(() => expect(container.textContent).toContain('Added 1 notes'))
  expect((await storage.readLibrary()).links.size).toBe(0)
})

it('disables linking offline and returns focus to ordinary import without fetching', async () => {
  const { checkbox, save, candidates, container } = await linkingPage()
  checkbox.focus()
  window.dispatchEvent(new Event('offline'))
  await nextTick()
  expect(checkbox.disabled).toBe(true)
  expect(document.activeElement).toBe(save)
  expect(container.textContent).toContain('Linking needs a connection')
  checkbox.click()
  expect(candidates).not.toHaveBeenCalled()
  window.dispatchEvent(new Event('online'))
  await nextTick()
  expect(checkbox.disabled).toBe(false)
  expect(checkbox.checked).toBe(false)
})

it('hides linking for an unsupported language', async () => {
  const { checkbox, candidates } = await linkingPage('hola,hello', 'es')
  expect(checkbox).toBeNull()
  expect(candidates).not.toHaveBeenCalled()
})

it('requires a fresh opt-in after changing languages or rereading the file', async () => {
  const candidates = vi.fn<Lexicon['candidates']>().mockResolvedValue({
    kind: 'ok', version: '2026-10-01', value: [makeLexeme()],
  })
  const { container } = await setup({ candidates, manifest: vi.fn(), currentManifest: vi.fn(), lexeme: vi.fn() })
  await selectFile(container, 'target,base\noasis,water')
  const change = async (index: number, value: string) => {
    const select = container.querySelectorAll<HTMLSelectElement>('.panel select')[index]!
    select.value = value
    select.dispatchEvent(new Event('change', { bubbles: true }))
    await nextTick()
  }
  expect(document.activeElement).toBe(container.querySelector('.panel select'))
  await change(1, 'fr')
  await change(2, 'de')
  const checkbox = container.querySelector<HTMLInputElement>('.link-option [type=checkbox]')!
  checkbox.click()
  await vi.waitFor(() => expect(container.textContent).toContain('1 will be linked'))
  await change(2, 'en')
  expect(checkbox.checked).toBe(false)
  expect(container.textContent).not.toContain('will be linked')
  checkbox.click()
  await change(1, 'es')
  expect(container.querySelector('.link-option [type=checkbox]')).toBeNull()
  await change(1, 'fr')
  expect(container.querySelector<HTMLInputElement>('.link-option [type=checkbox]')!.checked).toBe(false)
  container.querySelector<HTMLInputElement>('.link-option [type=checkbox]')!.click()
  await change(0, ',')
  await vi.waitFor(() => expect(container.textContent).toContain('notes to add'))
  expect(container.textContent).not.toContain('will be linked')
})

it('discards an unfinished check on disconnect and ignores its eventual success', async () => {
  const { candidates, checkbox, save, container, storage } = await linkingPage('oasis,water\nlivre,book')
  let finish!: () => void
  candidates.mockImplementationOnce(() => new Promise(resolve => {
    finish = () => resolve({ kind: 'ok', version: '2026-10-01', value: [makeLexeme()] })
  }))
  checkbox.click()
  await nextTick()
  window.dispatchEvent(new Event('offline'))
  finish()
  await nextTick()
  window.dispatchEvent(new Event('online'))
  await nextTick()
  expect(candidates).toHaveBeenCalledTimes(1)
  expect(checkbox.checked).toBe(false)
  expect(container.textContent).not.toContain('will be linked')
  save.click()
  await vi.waitFor(() => expect(container.textContent).toContain('Added 2 notes'))
  expect((await storage.readLibrary()).links.size).toBe(0)
})

it.each(['fr,de\nle livre,das Buch', 'German,FR\ndas Buch,le livre', 'base,target\ndas Buch,le livre'])('maps %s to the saved deck', async text => {
  const { container, storage } = await setup()
  await storage.appendEvent(makeDeckEvent({ targetLanguageCode: 'fr', baseLanguageCode: 'de' }))
  await selectFile(container, text)
  expect(container.textContent).not.toContain('Swap languages')
  container.querySelector<HTMLButtonElement>('.button-primary')!.click()
  await vi.waitFor(async () => expect(await storage.readNotes()).toMatchObject([{ targetText: 'le livre', meaning: 'das Buch' }]))
})

it('previews language headers, cancels without writing and saves the swapped direction', async () => {
  const { container, storage } = await setup()
  const text = 'German,FR,context,source\ndas Buch,le livre,example,book'
  const button = (label: string) => Array.from(container.querySelectorAll('button')).find(b => b.textContent?.trim() === label)!
  await selectFile(container, text)
  expect(container.textContent).toContain('Target language: German · Base language: French')
  button('Choose another file').click()
  await nextTick()
  expect((await storage.readLibrary()).decks).toHaveLength(0)
  await selectFile(container, text)
  const swap = button('Swap languages')
  swap.focus()
  swap.click()
  await nextTick()
  expect(document.activeElement).toBe(swap)
  expect(container.textContent).toContain('Target language: French · Base language: German')
  container.querySelector<HTMLButtonElement>('.button-primary')!.click()
  await vi.waitFor(async () => expect(await storage.readNotes()).toMatchObject([{ targetText: 'le livre', meaning: 'das Buch', context: 'example', source: 'book' }]))
  expect((await storage.readLibrary()).decks).toMatchObject([{ targetLanguageCode: 'fr', baseLanguageCode: 'de' }])
})

it('rejects a mismatched file on conflict and retry without writing', async () => {
  const { container, storage } = await setup()
  await selectFile(container, 'fr,en\nle livre,book')
  await storage.appendEvent(makeDeckEvent({ targetLanguageCode: 'fr', baseLanguageCode: 'de' }))
  const before = await storage.readLibrary()
  container.querySelector<HTMLButtonElement>('.button-primary')!.click()
  await vi.waitFor(() => expect(container.textContent).toContain('Expected French and German. Found French and English.'))
  expect(document.activeElement).toBe(container.querySelector('input[type=file]'))
  container.querySelector('button')!.click()
  await vi.waitFor(() => expect(container.textContent).toContain('Expected French and German. Found French and English.'))
  expect(await storage.readLibrary()).toEqual(before)
})

async function chooseDeck(container: HTMLElement, id: string) {
  const select = container.querySelector<HTMLSelectElement>('[aria-label="Deck"]')!
  select.value = id
  select.dispatchEvent(new Event('change', { bubbles: true }))
  await nextTick()
  await vi.waitFor(() => expect(select.disabled).toBe(false))
}

it('rechecks duplicates in the selected deck and saves there only', async () => {
  const { container, storage } = await setup()
  await storage.appendEvents([
    makeDeckEvent(),
    makeDeckEvent({ id: 'travel', name: 'Travel' }, 'other'),
    ...makeNoteEvents({ note: { targetText: 'bonjour', meaning: 'hello' } }),
  ])
  await selectFile(container, 'target,base\nbonjour,hello')
  expect(container.textContent).toContain('All notes are duplicates')
  await chooseDeck(container, 'travel')
  await vi.waitFor(() => expect(container.textContent).toContain('1 notes to add'))
  container.querySelector<HTMLButtonElement>('.button-primary')!.click()
  await vi.waitFor(() => expect(container.textContent).toContain('Added 1 notes'))
  expect(await storage.readNotes()).toMatchObject([{ deckId: 'default' }, { deckId: 'travel' }])
  expect((await storage.readLibrary()).decks).toHaveLength(2)
})

it.each([false, true])('infers a named deck and handles a concurrent name collision (%s)', async collision => {
  const { container, storage } = await setup()
  await storage.appendEvent(makeDeckEvent({ targetLanguageCode: 'fr', baseLanguageCode: 'en' }))
  await selectFile(container, 'en,fr\nbook,livre')
  await chooseDeck(container, '')
  await vi.waitFor(() => expect(container.textContent).toContain('Swap languages'))
  const save = container.querySelector<HTMLButtonElement>('.button-primary')!
  expect(save.disabled).toBe(true)
  const name = container.querySelector<HTMLInputElement>('input[required]')!
  expect(document.activeElement).toBe(name)
  name.value = ' Travel '
  name.dispatchEvent(new Event('input'))
  await nextTick()
  expect((await storage.readLibrary()).decks).toHaveLength(1)
  if (collision) await storage.appendEvent(makeDeckEvent({ id: 'other', name: 'travel' }, 'other'))
  save.click()
  if (collision) {
    await vi.waitFor(() => expect(container.textContent).toContain('Deck unavailable'))
    expect(await storage.readNotes()).toHaveLength(0)
    expect(container.querySelector<HTMLButtonElement>('.button-primary')!.disabled).toBe(true)
    return
  }
  await vi.waitFor(() => expect(container.textContent).toContain('Added 1 notes'))
  const { decks, notes } = await storage.readLibrary()
  const deck = decks.find(item => item.name === 'Travel')
  expect(deck).toMatchObject({ targetLanguageCode: 'en', baseLanguageCode: 'fr' })
  expect(notes).toMatchObject([{ deckId: deck!.id, targetText: 'book' }])
})

it('does not recreate a deck deleted during preview or save into Default', async () => {
  const { container, storage } = await setup()
  const event = makeDeckEvent({ id: 'travel', name: 'Travel' })
  await storage.appendEvent(event)
  await selectFile(container, 'target,base\nbonjour,hello')
  await chooseDeck(container, 'travel')
  await storage.appendDeckChange({ kind: 'delete', expected: event.deck }, 'delete', '2026-01-01T12:00:00.000Z')
  container.querySelector<HTMLButtonElement>('.button-primary')!.click()
  await vi.waitFor(() => expect(container.textContent).toContain('Deck unavailable'))
  expect(await storage.readLibrary()).toMatchObject({ decks: [], notes: [] })
})

it('requires explicit exclusion of compact hints when reversing the file languages', async () => {
  const { container, storage } = await setup()
  await selectFile(container, 'de,en,grammar\nessen,to eat,verb')
  const swap = Array.from(container.querySelectorAll('button')).find(button => button.textContent?.includes('Swap languages'))!
  swap.click()
  await nextTick()
  const save = container.querySelector<HTMLButtonElement>('button.button-primary')!
  expect(save.disabled).toBe(true)
  const ignore = container.querySelector<HTMLInputElement>('.link-option input')!
  ignore.click()
  await nextTick()
  expect(save.disabled).toBe(false)
  swap.click()
  await nextTick()
  swap.click()
  await nextTick()
  expect(save.disabled).toBe(true)
  container.querySelector<HTMLInputElement>('.link-option input')!.click()
  await nextTick()
  save.click()
  await vi.waitFor(async () => expect(await storage.readNotes()).toMatchObject([{ targetText: 'to eat', meaning: 'essen' }]))
  expect((await storage.readNotes())[0]?.grammar).toBeUndefined()
})

it('reports the original context field when reversed rows conflict after ignoring grammar', async () => {
  const { container, storage } = await setup()
  await selectFile(container, 'de,en,pos,context\nHaus,house,noun,A\nHaus,house,noun,B')
  const swap = Array.from(container.querySelectorAll('button')).find(button => button.textContent?.includes('Swap languages'))!
  swap.click()
  await nextTick()
  container.querySelector<HTMLInputElement>('.link-option input')!.click()
  await nextTick()
  expect(container.textContent).toContain('Conflicting contexts in rows 2, 3')
  expect(container.textContent).toContain('Line 2, character 17, field 4 (context): A')
  expect(container.textContent).toContain('Line 3, character 17, field 4 (context): B')
  expect(container.querySelector<HTMLButtonElement>('button.button-primary')!.disabled).toBe(true)
  swap.click()
  await nextTick()
  expect(container.textContent).toContain('Conflicting contexts')
  expect(await storage.readNotes()).toEqual([])
})

it('hides confirmation when ignoring reversed grammar leaves only duplicates', async () => {
  const { container, storage } = await setup()
  await storage.appendEvents([makeDeckEvent(), ...makeNoteEvents({ note: { targetText: 'bonjour', meaning: 'hello' } })])
  await selectFile(container, 'en,fr,pos\nhello,bonjour,noun')
  container.querySelector<HTMLInputElement>('.link-option input')!.click()
  await nextTick()
  expect(container.textContent).toContain('All notes are duplicates')
  expect(container.textContent).not.toContain('Import 0 notes')
})
