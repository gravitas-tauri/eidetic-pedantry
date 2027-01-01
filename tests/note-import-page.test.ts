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

async function setup(lexicon?: Lexicon, fromDeck?: string) {
  const scheduler = createFsrsScheduler()
  const storage = createMemoryStorage(scheduler)
  let id = 0
  const services = { scheduler, storage, lexicon, clock: { now: () => '2026-01-01T12:00:00.000Z' }, ids: { generate: () => `id-${String(++id).padStart(4, '0')}` } }
  await router.push({ name: 'note-import', query: { fromDeck } })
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

async function nameDeck(container: HTMLElement, name = 'Travel') {
  const input = container.querySelector<HTMLInputElement>('input[aria-describedby="deck-name-help"]')!
  input.value = name
  input.dispatchEvent(new Event('input', { bubbles: true }))
  await nextTick()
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
  await nameDeck(container)
  const save = container.querySelector('button')!
  expect(save.disabled).toBe(true)
  save.click()
  expect(await storage.readNotes()).toHaveLength(0)
})

it('adds unique import tags and saves only the most complete grammar', async () => {
  const { container, storage } = await setup()
  await selectFile(container, 'de,en,pos\nanfangen,to begin,verb\nanfangen,to begin,verb.separable')
  const tags = container.querySelector<HTMLInputElement>('[name=import-tags]')!
  tags.value = 'Course Y, Module X,Course Y'
  tags.dispatchEvent(new Event('input'))
  await nextTick()
  expect(container.textContent).toContain('Removed row 2')
  await nameDeck(container)
  container.querySelector<HTMLButtonElement>('button.button-primary')!.click()
  await vi.waitFor(async () => expect(await storage.readNotes()).toMatchObject([{
    tags: ['Course Y', 'Module X'], grammar: { pos: 'verb', separable: 'yes' },
  }]))
})

it('creates both directions in a new named deck after a failed save', async () => {
  const { container, storage } = await setup(undefined, 'default')
  await storage.appendEvent(makeDeckEvent())
  vi.spyOn(console, 'error').mockImplementation(() => {})
  vi.spyOn(storage, 'appendEvents').mockRejectedValueOnce(new Error('failed'))
  await selectFile(container, 'fr,en\nbonjour,hello')
  const destination = container.querySelector<HTMLSelectElement>('select[aria-label="Deck"]')!
  destination.value = ''
  destination.dispatchEvent(new Event('change', { bubbles: true }))
  await nextTick()
  await vi.waitFor(() => expect(destination.disabled).toBe(false))
  const name = container.querySelector<HTMLInputElement>('input[aria-describedby="deck-name-help"]')!
  name.value = 'Travel'
  name.dispatchEvent(new Event('input', { bubbles: true }))
  const button = [...container.querySelectorAll('button')].find(item => item.textContent?.includes('Import 1 notes'))!
  await nextTick()
  button.click()
  await vi.waitFor(() => expect(container.textContent).toContain('Could not import notes'))
  expect(await storage.readNotes()).toHaveLength(0)
  container.querySelector<HTMLButtonElement>('.button-primary')!.click()
  await vi.waitFor(() => expect(container.textContent).toContain('Added 1 notes'))
  expect((await storage.readCards()).map(card => card.type)).toEqual(['recognition', 'production'])
  const travel = (await storage.readLibrary()).decks.find(deck => deck.name === 'Travel')!
  expect(travel.cardTypes).toEqual(['recognition', 'production'])
  expect(container.querySelector('a')?.getAttribute('href')).toBe(router.resolve({ name: 'deck', params: { deckId: travel.id } }).href)
})

it('ignores older deck defaults', async () => {
  const { container, storage } = await setup()
  await storage.appendEvents([makeDeckEvent({ cardTypes: ['production'] })])
  await selectFile(container, 'fr,en\nbonjour,hello')
  expect(container.querySelector('input[value="production"]')).toBeNull()
  container.querySelector<HTMLButtonElement>('.button-primary')!.click()
  await vi.waitFor(() => expect(container.textContent).toContain('Added 1 notes'))
  expect((await storage.readCards()).map(card => card.type)).toEqual(['recognition', 'production'])
})

it('requires a name for the first deck and creates it with both directions', async () => {
  const { container, storage } = await setup()
  await selectFile(container, 'fr,en\nbonjour,hello')
  await nextTick()
  const select = container.querySelector<HTMLSelectElement>('select[aria-label="Deck"]')!
  expect([...select.options].map(option => option.text)).toEqual(['New deck'])
  const name = container.querySelector<HTMLInputElement>('input[aria-describedby="deck-name-help"]')!
  expect(document.activeElement).toBe(name)
  const save = container.querySelector<HTMLButtonElement>('.button-primary')!
  expect(save.disabled).toBe(true)
  save.click()
  expect(await storage.readEvents()).toEqual([])
  await nameDeck(container, ' Default ')
  save.click()
  await vi.waitFor(() => expect(container.textContent).toContain('Added 1 notes'))
  expect((await storage.readCards()).map(card => card.type)).toEqual(['recognition', 'production'])
  expect((await storage.readLibrary()).decks).toMatchObject([{ id: expect.stringMatching(/^id-/), name: 'Default', cardTypes: ['recognition', 'production'] }])
  // Another file starts on the deck just created.
  ;[...container.querySelectorAll('button')].find(item => item.textContent?.includes('Import another file'))!.click()
  await nextTick()
  await selectFile(container, 'fr,en\nmerci,thanks')
  expect(container.querySelector<HTMLSelectElement>('select[aria-label="Deck"]')!.selectedOptions[0]!.text).toBe('Default')
})

it('keeps the file when another window takes the first deck name and can import into that deck', async () => {
  const { container, storage } = await setup()
  await selectFile(container, 'fr,en\nbonjour,hello')
  await nameDeck(container)
  await storage.appendEvent(makeDeckEvent({ id: 'travel', name: 'Travel', cardTypes: ['production'] }))
  container.querySelector<HTMLButtonElement>('.button-primary')!.click()
  await vi.waitFor(() => expect(container.textContent).toContain('Deck unavailable'))
  expect(await storage.readNotes()).toHaveLength(0)
  expect(container.textContent).toContain('Choose a different deck name.')
  await chooseDeck(container, 'travel')
  await vi.waitFor(() => expect(container.querySelector('.button-primary')).not.toBeNull())
  container.querySelector<HTMLButtonElement>('.button-primary')!.click()
  await vi.waitFor(() => expect(container.textContent).toContain('Added 1 notes'))
  expect((await storage.readCards()).map(card => card.type)).toEqual(['recognition', 'production'])
  expect((await storage.readLibrary()).decks).toMatchObject([{ id: 'travel', cardTypes: ['production'] }])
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
  await nameDeck(container)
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
  await nameDeck(container)
  await vi.waitFor(() => expect(container.querySelector('button')!.disabled).toBe(false))
  container.querySelector('button')!.click()
  await vi.waitFor(() => expect(container.textContent).toContain('Added 1 notes'))
  expect((await storage.readNotes())[0]!.targetText).toBe('new')
})

it('recalculates the preview if another window chooses a deck language', async () => {
  const { container, storage } = await setup()
  await storage.appendEvent(makeDeckEvent())
  await selectFile(container, 'target,base\na,b')
  await storage.appendEvent(makeDeckEvent({ targetLanguageCode: 'de' }, 'outside', '2026-01-01T12:00:00.000Z'))
  await vi.waitFor(() => expect(container.querySelector('button')!.disabled).toBe(false))
  container.querySelector('button')!.click()
  await vi.waitFor(() => expect(container.textContent).toContain('Deck languages were chosen in another window'))
  expect(container.textContent).toContain('Target language: German')
  expect(await storage.readNotes()).toHaveLength(0)
  container.querySelector('button')!.click()
  await vi.waitFor(() => expect(container.textContent).toContain('Added 1 notes'))
  expect((await storage.readLibrary()).decks[0]!.targetLanguageCode).toBe('de')
})

it('preserves refresh errors after a deck language conflict and allows retry', async () => {
  const { container, storage } = await setup()
  await storage.appendEvent(makeDeckEvent())
  vi.spyOn(console, 'error').mockImplementation(() => {})
  await selectFile(container, 'target,base\na,b')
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
  expect(checkbox).toBeNull()
  await vi.waitFor(() => expect(container.textContent).toContain('2 need confirmation'))
  expect(container.textContent).toContain('2 will be linked')
  expect(candidates).toHaveBeenCalledTimes(4)
  expect(storage.readImportLexicon().checks.size).toBe(0)
  save.click()
  save.click()
  await vi.waitFor(() => expect(container.textContent).toContain('5 notes added, 2 linked'))
  expect(document.activeElement?.textContent).toContain('View notes')
  const { notes, links, cards } = await storage.readLibrary()
  expect(cards).toHaveLength(10)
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

it('retries failed checks and automatically checks after reconnecting', async () => {
  const { save, candidates, container } = await linkingPage()
  window.dispatchEvent(new Event('offline'))
  await nextTick()
  expect(save.disabled).toBe(false)
  expect(container.textContent).toContain('when you reconnect')
  candidates.mockResolvedValueOnce({ kind: 'unavailable' })
  window.dispatchEvent(new Event('online'))
  await vi.waitFor(() => expect(container.textContent).toContain('Could not check words'))
  expect(save.disabled).toBe(false)
  const retry = () => [...container.querySelectorAll('button')].find(item => item.textContent?.trim() === 'try again')!
  candidates.mockResolvedValueOnce({ kind: 'unavailable' })
  const first = retry()
  first.focus()
  first.click()
  await vi.waitFor(() => {
    expect(retry()).not.toBe(first)
    expect(document.activeElement).toBe(retry())
  })
  retry().click()
  await vi.waitFor(() => expect(container.textContent).toContain('1 will be linked'))
  expect(document.activeElement).toBe(save)
})

it('hides linking for an unsupported language', async () => {
  const { checkbox, candidates } = await linkingPage('hola,hello', 'es')
  expect(checkbox).toBeNull()
  expect(candidates).not.toHaveBeenCalled()
})

it('checks again after changing languages or rereading the file', async () => {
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
  expect(document.activeElement).toBe(container.querySelector('input[aria-describedby="deck-name-help"]'))
  await change(1, 'fr')
  await change(2, 'de')
  await vi.waitFor(() => expect(container.textContent).toContain('1 will be linked'))
  await change(2, 'en')
  await vi.waitFor(() => expect(candidates).toHaveBeenCalledTimes(2))
  await change(1, 'es')
  expect(container.textContent).not.toContain('will be linked')
  await change(1, 'fr')
  await vi.waitFor(() => expect(candidates).toHaveBeenCalledTimes(3))
  await change(0, ',')
  await vi.waitFor(() => expect(container.textContent).toContain('notes to add'))
  expect(container.textContent).not.toContain('will be linked')
  await change(1, 'fr')
  await change(2, 'de')
  await vi.waitFor(() => expect(candidates).toHaveBeenCalledTimes(4))
})

it.each(['disconnect', 'cancel', 'cancel and retry'])('discards an unfinished check on %s and ignores its eventual success', async action => {
  const { candidates, save, container, storage } = await linkingPage('oasis,water\nlivre,book')
  window.dispatchEvent(new Event('offline'))
  await nextTick()
  candidates.mockClear()
  let finish!: () => void
  candidates.mockImplementationOnce(() => new Promise(resolve => {
    finish = () => resolve({ kind: 'ok', version: '2026-10-01', value: [makeLexeme()] })
  }))
  window.dispatchEvent(new Event('online'))
  await nextTick()
  expect(save.disabled).toBe(true)
  if (action === 'disconnect') window.dispatchEvent(new Event('offline'))
  else {
    const cancel = [...container.querySelectorAll('button')].find(item => item.textContent?.trim() === 'Cancel check')!
    cancel.focus()
    cancel.click()
    await nextTick()
    expect(document.activeElement).toBe(save)
    expect(save.disabled).toBe(false)
  }
  finish()
  await nextTick()
  expect(candidates).toHaveBeenCalledTimes(1)
  expect(container.textContent).not.toContain('will be linked')
  if (action === 'cancel and retry') {
    expect(container.textContent).toContain('Check cancelled.')
    const retry = [...container.querySelectorAll('button')].find(item => item.textContent?.trim() === 'try again')!
    retry.focus()
    retry.click()
    await vi.waitFor(() => expect(container.textContent).toContain('2 will be linked'))
    expect(document.activeElement).toBe(save)
    return
  }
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
  await nameDeck(container)
  container.querySelector<HTMLButtonElement>('.button-primary')!.click()
  await vi.waitFor(async () => expect(await storage.readNotes()).toMatchObject([{ targetText: 'le livre', meaning: 'das Buch', context: 'example', source: 'book' }]))
  expect((await storage.readLibrary()).decks).toMatchObject([{ targetLanguageCode: 'fr', baseLanguageCode: 'de' }])
})

it('rejects a mismatched file on conflict and retry without writing', async () => {
  const { container, storage } = await setup()
  await storage.appendEvent(makeDeckEvent())
  await selectFile(container, 'fr,en\nle livre,book')
  await storage.appendEvent(makeDeckEvent({ targetLanguageCode: 'fr', baseLanguageCode: 'de' }, 'outside', '2026-01-01T12:00:00.000Z'))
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

it('does not recreate a deck deleted during preview or save elsewhere', async () => {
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
  await nameDeck(container)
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
