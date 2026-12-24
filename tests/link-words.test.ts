// @vitest-environment jsdom
import { cleanFrench } from '../src/core/grammar/fr/clean'
import 'fake-indexeddb/auto'
import { IDBFactory } from 'fake-indexeddb'
import { afterEach, expect, it, vi } from 'vitest'
import { createApp, h, shallowRef } from 'vue'
import { RouterView } from 'vue-router'
import { router } from '../src/app/router'
import { createServices, servicesKey } from '../src/app/providers'
import { rankCandidates } from '../src/core/lexicon'
import { readJsonBackup, writeJsonBackup } from '../src/infra/importExport/json'
import { makeDeckEvent, makeLexeme, makeNoteEvents } from './fixtures'

const version = '2026-10-01'
const oasis = makeLexeme()
const pound = makeLexeme({ lemma: 'livre' })
const book = makeLexeme({ lemma: 'livre', gender: 'm' })
let cleanup = () => {}
afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

async function setup(initial: 'both' | 'empty' | 'livre' = 'both') {
  vi.stubGlobal('indexedDB', new IDBFactory())
  vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false)
  const fetch = vi.fn()
  vi.stubGlobal('fetch', fetch)
  const services = await createServices()
  const { storage } = services
  const { store } = services.linking!
  await storage.appendEvents([makeDeckEvent(), ...makeNoteEvents({ note: { targetText: "l'oasis (f.)" } }),
    ...makeNoteEvents({ note: { id: 'm', targetText: 'la livre' }, card: { id: 'b' }, noteEventId: '3', cardEventId: '4' }),
    ...makeNoteEvents({ note: { id: 'p', targetText: "je m'en fous" }, card: { id: 'd' }, noteEventId: '5', cardEventId: '6' })])
  async function check(id: string) {
    const note = (await storage.readNotes()).find(item => item.id === id)!
    const cleanedText = cleanFrench(note.targetText)
    if (cleanedText.kind !== 'word') throw new Error('Expected a word')
    const candidates = rankCandidates(note.id === 'n' ? [oasis] : [book, pound], cleanedText.hints)
    await store.saveCheck(note.id, { version, cleanedText, candidates, candidateIds: candidates.map(item => item.id) })
  }
  const { background } = services.linking!
  await vi.waitFor(() => expect(background.busy).toBe(false))
  if (initial === 'both') await check('n')
  if (initial !== 'empty') await check('m')
  background.busy = initial !== 'both'
  await router.push(initial === 'both' ? '/library' : '/library/link-words')
  const root = document.createElement('div')
  document.body.append(root)
  const app = createApp({ render: () => h(RouterView) }).use(router).provide(servicesKey, shallowRef(services))
  app.mount(root)
  cleanup = () => { app.unmount(); root.remove(); services.closeStorage?.() }
  const see = (text: string) => vi.waitFor(() => expect(root.textContent).toContain(text))
  const button = (text: string) => [...root.querySelectorAll('button,a')].find(item => item.textContent?.trim() === text) as HTMLElement
  const click = (text: string) => button(text).click()
  const focus = () => vi.waitFor(() => expect(document.activeElement).toBe(button('Link')))
  if (initial === 'both') {
    await see('2 notes can be linked')
    click('Link words')
    await see('1 of 2')
    await focus()
  }
  return { storage, store, root, see, click, focus, fetch, check, background }
}

it('links checked words offline, undoes either decision and skips without writing', async () => {
  const { storage, store, root, see, click, focus, fetch } = await setup()
  const before = await storage.readLibrary()
  expect(root.querySelectorAll('input')).toHaveLength(1)
  click('Link')
  click('Link')
  await see('2 of 2')
  await focus()
  expect(root.querySelectorAll('input')).toHaveLength(2)
  expect(root.querySelector<HTMLInputElement>('input:checked')?.value).toBe(pound.id)
  click('Undo')
  await see('Undone')
  await focus()
  click('Stop suggesting links for this note')
  await see("Won't suggest")
  await focus()
  click('Undo')
  await see('Undone')
  click('Skip for now')
  await focus()
  click('Link')
  await see('1 linked, 1 skipped')
  expect(fetch).not.toHaveBeenCalled()
  const history = await storage.readEvents()
  expect(history.slice(7).map(event => event.type)).toEqual(['noteLinked', 'noteUnlinked', 'noteLinkDeclined', 'noteUnlinked', 'noteLinked'])
  expect(readJsonBackup(writeJsonBackup(history, {})).events).toEqual(history)
  expect(await store.savedLexemes()).toHaveLength(2)
  expect(await storage.readLibrary()).toMatchObject({ notes: before.notes, cards: before.cards })
  const note = before.notes.find(item => item.id === 'm')!
  await storage.appendNoteDeletion(note, 'delete', history[history.length - 1]!.timestamp)
  expect((await storage.readLibrary()).links.has('m')).toBe(false)
})

it('offers a skipped note again on the next visit but keeps suggestions off for a declined note', async () => {
  const { click, see, focus, root } = await setup()
  click('Skip for now')
  await see('2 of 2')
  click('Stop suggesting links for this note')
  await see('1 skipped, 1 declined')
  click('Back to Library')
  await vi.waitFor(() => expect(router.currentRoute.value.name).toBe('library'))
  await router.push('/library/link-words')
  await see('1 of 1')
  await focus()
  expect(root.textContent).toContain("l'oasis (f.)")
})

it('reopens a decline and changes or unlinks without editing the note', async () => {
  const { storage, root, see, click } = await setup()
  click('Skip for now')
  click('Stop suggesting links for this note')
  await see('1 declined')
  await router.push('/library/m/edit')
  await see('Find a word')
  click('Find a word')
  await see('Link to a word?')
  click('Link')
  await see('Linked to livre: noun, feminine')
  const panel = root.querySelector('.form-panel > section.panel')
  expect(panel?.querySelector('h2')?.textContent?.trim()).toBe('Lexeme link')
  expect(panel?.textContent).toContain('Unlink')
  expect(panel?.nextElementSibling?.textContent).toContain('Save')
  expect(panel?.nextElementSibling?.textContent).toContain('Cancel')
  click('Change')
  await see('Link to a word?')
  expect(panel?.querySelector('input[type=radio]')).toBeTruthy()
  root.querySelectorAll('input[type=radio]')[1]!.dispatchEvent(new MouseEvent('click', { bubbles: true }))
  click('Link')
  await see('Linked to livre: noun, masculine')
  await see('Masculine (from linked word)')
  click('Unlink')
  await see('Unlinked.')
  expect((await storage.readEvents()).slice(7).map(item => item.type)).toEqual(['noteLinkDeclined', 'noteLinked', 'noteLinked', 'noteUnlinked'])
})

it('keeps Check links accessible with no suggestions after removal', async () => {
  const { store, storage, see, click } = await setup()
  click('Link')
  await see('2 of 2')
  click('Stop suggesting links for this note')
  await see('1 declined')
  await store.saveLexeme({ lexeme: oasis, version: '2027-01-01', inLexicon: false })
  click('Back to Library')
  await see('Check links')
  click('Check links')
  await see('No longer in the lexicon.')
  click("l'oasis (f.) · hello")
  await see('Unlink')
  await see('No longer in the lexicon.')
  expect((await storage.readLibrary()).links.get('n')?.type).toBe('noteLinked')
})

it('views saved inflected forms offline without changing data, including removed words', async () => {
  const { store, storage, root, see, click, fetch } = await setup()
  click('Link')
  await see('2 of 2')
  await store.saveLexeme({ lexeme: { ...oasis, forms: { pl: ['oasis', 'oasises'] } }, version, inLexicon: false })
  await router.push('/library/n/edit')
  await see('View inflected forms')
  const events = await storage.readEvents()
  const library = await storage.readLibrary()
  click('View inflected forms')
  await see('Inflected forms of oasis')
  expect(root.querySelector('table')?.textContent).toContain('oasis, oasises')
  expect(fetch).not.toHaveBeenCalled()
  expect(await storage.readEvents()).toEqual(events)
  expect(await storage.readLibrary()).toEqual(library)
  click('Hide inflected forms')
  await vi.waitFor(() => expect(root.querySelector('table')).toBeNull())
})

it('explains a missing saved word instead of guessing forms', async () => {
  const { storage, see, click, root } = await setup()
  await storage.appendEvent({ type: 'noteLinked', schemaVersion: 1, id: 'later', timestamp: '2027-01-01T00:00:00.000Z',
    noteId: 'n', lexemeId: 'fr:absent:adj', via: 'person', side: 'target' })
  await router.push('/library/n/edit')
  await see('View inflected forms')
  click('View inflected forms')
  await see('The linked word is unavailable.')
  expect(root.querySelector('table')).toBeNull()
})

it('shows missing selections and permits retry after a failed read', async () => {
  const { storage, store, see, click, root } = await setup()
  click('Link')
  await see('2 of 2')
  await store.saveLexeme({ lexeme: { ...oasis, forms: {} }, version, inLexicon: true })
  await router.push('/library/n/edit')
  await see('View inflected forms')
  vi.spyOn(console, 'error').mockImplementation(() => {})
  const read = vi.spyOn(storage, 'readLibrary').mockRejectedValueOnce(new Error('read failed'))
  click('View inflected forms')
  await see('Could not load links.')
  click('Retry')
  await see('View inflected forms')
  click('View inflected forms')
  await see('Missing form')
  expect(root.querySelector('table')?.textContent).toContain('plural')
  read.mockRestore()
})

it('rolls back both stores on failure and refuses a stale decision', async () => {
  const { store, storage, click, see, focus } = await setup()
  const log = await storage.readEvents()
  vi.spyOn(console, 'error').mockImplementation(() => {})
  const generate = vi.spyOn(crypto, 'randomUUID').mockReturnValueOnce(log[0]!.id as ReturnType<typeof crypto.randomUUID>)
  click('Link')
  await see('Could not save')
  await focus()
  generate.mockRestore()
  expect(await storage.readEvents()).toEqual(log)
  expect(await store.savedLexemes()).toEqual([])
  await storage.appendEvent({ type: 'noteLinkDeclined', schemaVersion: 1, id: 'other', noteId: 'n', timestamp: '2027-01-01T00:00:00.000Z' })
  click('Link')
  await see('changed in another window')
  await see('Suggestions are off for this note.')
  expect(await storage.readEvents()).toHaveLength(8)
  expect(await store.savedLexemes()).toEqual([])
})

it('keeps the original link after editing the target into a phrase and offers no new match', async () => {
  const { storage, click, see, root } = await setup()
  click('Link')
  await see('2 of 2')
  const note = (await storage.readNotes()).find(item => item.id === 'n')!
  await storage.appendNoteEdit(note, { ...note, targetText: "je m'en fous" }, 'edit', '2026-01-02T00:00:00.000Z')
  await router.push('/library/n/edit')
  await see('This no longer matches the target text.')
  expect(root.querySelector('input[type=radio]')).toBeNull()
  expect((await storage.readLibrary()).links.get('n')).toMatchObject({ lexemeId: oasis.id })
})

it('rejects invalid IDs and missing notes while accepting a well-formed absent lexeme', async () => {
  const { storage } = await setup()
  const event = {
    type: 'noteLinked', schemaVersion: 1, id: 'later', timestamp: '2027-01-01T00:00:00.000Z',
    noteId: 'n', lexemeId: 'fr:absent:adj', via: 'person', side: 'target',
  } as const
  await expect(storage.appendEvent({ ...event, lexemeId: 'fr:absent:noun' })).rejects.toThrow()
  await expect(storage.appendEvent({ ...event, noteId: 'gone' })).rejects.toThrow()
  await storage.appendEvent(event)
  expect((await storage.readLibrary()).links.get('n')).toEqual(event)
  await router.push('/library/n/edit')
  await vi.waitFor(() => expect(document.body.textContent).toContain('Word not found in the lexicon.'))
})

it('shows matches after startup and again after finishing without losing Undo', async () => {
  const { see, check, background, focus, click } = await setup('empty')
  await see('No notes to link')
  await check('n')
  background.busy = false
  await see('1 of 1')
  await focus()
  click('Link')
  await see('All notes checked')
  background.busy = true
  await check('m')
  background.busy = false
  await see('2 of 2')
  await focus()
  click('Undo')
  await see('1 of 2')
})

it('preserves the active choice and shows new matches after Skip', async () => {
  const { see, check, background, focus, click, root } = await setup('livre')
  await see('1 of 1')
  const radio = root.querySelectorAll<HTMLInputElement>('input')[1]!
  radio.focus()
  radio.click()
  await check('n')
  background.busy = false
  await see('1 of 1')
  expect(document.activeElement).toBe(radio)
  expect(radio.checked).toBe(true)
  click('Skip for now')
  await see('2 of 2')
  await see("l'oasis")
  await focus()
  click('Skip for now')
  await see('2 skipped')
})

it('rejects a stale choice when another window changes grammar without changing the text', async () => {
  const { storage, click, see } = await setup()
  const note = (await storage.readNotes()).find(item => item.id === 'n')!
  await storage.appendNoteEdit(note, { ...note, grammar: { gender: 'f' } }, 'other', '2027-01-01T00:00:00.000Z')
  click('Link')
  await see('changed in another window')
  expect((await storage.readLibrary()).links.size).toBe(0)
})

it('inherits offline, saves only overrides and restores the linked default when cleared', async () => {
  const { storage, root, see, click, fetch } = await setup()
  await router.push('/library/m/edit')
  await see('Link to a word?')
  click('Link')
  await see('Feminine (from linked word)')
  const original = await storage.readEvents()
  const cards = await storage.readCards()
  const [pos, gender, number] = root.querySelectorAll<HTMLSelectElement>('.grammar select')
  expect(pos!.selectedOptions[0]?.textContent).toContain('Noun (from linked word)')
  expect(number!.selectedOptions[0]?.textContent).toContain('Not specified')
  click('Save')
  await see('Saved.')
  expect(await storage.readEvents()).toEqual(original)
  const meaning = root.querySelectorAll('textarea')[1]!
  meaning.value = 'pound'
  meaning.dispatchEvent(new Event('input'))
  await see('Unlink')
  click('Save')
  const note = async () => (await storage.readNotes()).find(item => item.id === 'm')!
  await vi.waitFor(async () => expect((await note()).meaning).toBe('pound'))
  expect(await note()).not.toHaveProperty('grammar')
  gender!.value = 'm'
  gender!.dispatchEvent(new Event('change'))
  await see('Check the link')
  expect(root.textContent).not.toContain('Unlink')
  click('Save')
  await vi.waitFor(async () => expect((await note()).grammar).toEqual({ gender: 'm' }))
  gender!.value = ''
  gender!.dispatchEvent(new Event('change'))
  await vi.waitFor(() => expect(root.textContent).not.toContain('Check the link'))
  click('Save')
  await vi.waitFor(async () => expect(await note()).not.toHaveProperty('grammar'))
  expect(gender!.selectedOptions[0]?.textContent).toContain('Feminine (from linked word)')
  await see('Unlink')
  click('Unlink')
  await see('Unlinked.')
  expect(root.textContent).not.toContain('from linked word')
  expect(await storage.readCards()).toEqual(cards)
  expect(fetch).not.toHaveBeenCalled()
})

it('selects available tenses offline, retries a failure and reopens the twelve saved questions', async () => {
  const { storage, store, root, see, click, fetch } = await setup()
  const verb = makeLexeme({ lemma: 'avoir', pos: 'verb', tags: ['aux:avoir'], forms: {
    'ind.pres.1.sg': ['ai'], 'ind.pres.2.sg': ['as'], 'ind.pres.3.sg': ['a'],
    'ind.pres.1.pl': ['avons'], 'ind.pres.2.pl': ['avez'], 'ind.pres.3.pl': ['ont'], 'ptcp.past': ['eu'],
  } })
  await storage.appendEvents([
    ...makeNoteEvents({ note: { id: 'verb', targetText: 'avoir' }, card: { id: 'v' }, noteEventId: '7', cardEventId: '8' }),
    { id: '9', schemaVersion: 1, type: 'noteLinked', lexemeId: verb.id, side: 'target', via: 'import',
      noteId: 'verb', timestamp: '2026-01-02T00:00:00.000Z' },
  ])
  await store.saveLexeme({ lexeme: verb, version, inLexicon: true })
  await router.push('/library/verb/edit')
  await see('View inflected forms')
  const before = await storage.readEvents()
  const meaning = root.querySelectorAll('textarea')[1]!
  meaning.value = 'unsaved draft'
  meaning.dispatchEvent(new Event('input'))
  click('View inflected forms')
  await see('Inflected forms of avoir')
  const headers = root.querySelectorAll<HTMLInputElement>('thead input')
  root.querySelector<HTMLInputElement>('tbody input')!.click()
  await see('1 selected')
  expect(headers[0]!.indeterminate).toBe(true)
  headers[0]!.click()
  await see('6 selected')
  headers[1]!.click()
  await see('12 selected')
  const write = vi.spyOn(store, 'writeFormChoices').mockRejectedValueOnce(new Error('full'))
  click('Generate cards')
  await see('Nothing saved. Try again.')
  expect(await storage.readEvents()).toEqual(before)
  expect(root.querySelectorAll('tbody input:checked')).toHaveLength(12)
  click('Generate cards')
  click('Generate cards')
  await see('Generated 12 cards.')
  expect(document.activeElement?.textContent).toContain('Generated 12 cards.')
  expect(write).toHaveBeenCalledTimes(2)
  expect(meaning.value).toBe('unsaved draft')
  expect((await storage.readNotes()).find(item => item.id === 'verb')?.meaning).toBe('hello')
  click('Hide inflected forms')
  await see('View inflected forms')
  click('View inflected forms')
  await see('12 selected · 0 new')
  const cards = (await storage.readCards()).filter(card => card.form)
  expect(new Set(cards.map(card => card.id)).size).toBe(12)
  expect(new Set(cards.map(card => card.form!.features)).size).toBe(12)
  expect(cards.every(card => card.type === 'conjugation' && card.noteId === 'verb')).toBe(true)
  root.querySelector<HTMLInputElement>('thead input')!.click()
  await see('6 selected')
  click('Save card choices')
  await see('Card choices saved.')
  expect((await storage.readCards()).filter(card => card.requested)).toHaveLength(6)
  expect(fetch).not.toHaveBeenCalled()
})

it.each(['submit', 'background'])('reports stale choices on %s and refreshes on reopening', async mode => {
  const { storage, store, root, see, click, background } = await setup()
  click('Link')
  await see('2 of 2')
  await router.push('/library/n/edit')
  await see('View inflected forms')
  click('View inflected forms')
  await see('Inflected forms of oasis')
  root.querySelector<HTMLInputElement>('tbody input')!.click()
  await see('1 selected')
  await store.saveLexeme({ lexeme: { ...oasis, forms: {} }, version: '2027-01-01', inLexicon: true })
  if (mode === 'background') {
    background.busy = true
    await Promise.resolve()
    background.busy = false
  } else click('Generate cards')
  await see('Close and reopen the forms')
  expect((await storage.readCards()).some(card => card.form)).toBe(false)
  click('Hide inflected forms')
  await see('View inflected forms')
  click('View inflected forms')
  await see('Missing form')
  expect(root.querySelectorAll('tbody input')).toHaveLength(1)
  await see('0 selected')
})

it('keeps an existing request editable when a lexicon refresh removes the plural', async () => {
  const { storage, store, root, see, click } = await setup()
  click('Link')
  await see('2 of 2')
  await router.push('/library/n/edit')
  await see('View inflected forms')
  click('View inflected forms')
  await see('Inflected forms of oasis')
  root.querySelector<HTMLInputElement>('tbody tr:last-child input')!.click()
  await see('1 selected')
  click('Generate cards')
  await see('Generated 1 card.')
  click('Hide inflected forms')
  await see('View inflected forms')
  await store.saveLexeme({ lexeme: { ...oasis, forms: {} }, version: '2027-01-01', inLexicon: true })
  click('View inflected forms')
  await see('Saved questions')
  await see('oasis · pluriel · oasiss')
  const saved = root.querySelector<HTMLInputElement>('section.panel fieldset input')!
  expect(saved.checked).toBe(true)
  saved.click()
  await see('0 selected')
  click('Save card choices')
  await see('Card choices saved.')
  expect((await storage.readCards()).find(card => card.form)?.requested).toBe(false)
})

it('can clear and reselect a restored question without a saved lexeme', async () => {
  const { storage, root, see, click } = await setup()
  await storage.appendEvents([
    { type: 'noteLinked', id: 'link', noteId: 'n', timestamp: version + 'T00:00:00.000Z',
      schemaVersion: 1, lexemeId: oasis.id, side: 'target', via: 'import' },
    { type: 'cardAdded', id: 'added', schemaVersion: 2, timestamp: '2028-01-01T00:00:00.000Z',
      reportedAt: '2028-01-01T00:00:00.000Z', parentIds: [],
      card: { id: 'plural', noteId: 'n', schemaVersion: 2, type: 'plural',
        form: { lexemeId: oasis.id, features: 'pl', prompt: 'oasis · pluriel', answers: ['oasiss'] } } },
  ])
  await router.push('/library/n/edit')
  await see('View inflected forms')
  click('View inflected forms')
  await see('Saved questions')
  expect(root.querySelector('tbody input')).toBeNull()
  for (const requested of [false, true]) {
    root.querySelector<HTMLInputElement>('section.panel fieldset input')!.click()
    await see((requested ? '1' : '0') + ' selected')
    click('Save card choices')
    await vi.waitFor(async () => expect((await storage.readCards()).find(card => card.id === 'plural')?.requested).toBe(requested))
    await vi.waitFor(() => expect(document.activeElement?.textContent).toContain('Card choices saved.'))
  }
})

it('keeps confirmation and focus when refreshing after generation fails', async () => {
  const { storage, store, root, see, click } = await setup()
  click('Link')
  await see('2 of 2')
  await router.push('/library/n/edit')
  await see('View inflected forms')
  click('View inflected forms')
  await see('Inflected forms of oasis')
  root.querySelector<HTMLInputElement>('tbody tr:last-child input')!.click()
  await see('1 selected')
  vi.spyOn(console, 'error').mockImplementation(() => {})
  vi.spyOn(storage, 'readLibrary').mockRejectedValueOnce(new Error('refresh failed'))
  const write = vi.spyOn(store, 'writeFormChoices')
  click('Generate cards')
  await see('Could not load links')
  expect(document.activeElement?.textContent).toContain('Generated 1 card.')
  click('Retry')
  await see('Save card choices')
  expect(write).toHaveBeenCalledTimes(1)
})

it('marks only the Library row with conflicting explicit grammar and explains how to resolve it', async () => {
  const { root, click, see, storage } = await setup()
  await router.push('/library/m/edit')
  await see('Link to a word?')
  click('Link')
  await see('Feminine (from linked word)')
  const gender = root.querySelectorAll<HTMLSelectElement>('.grammar select')[1]!
  gender.value = 'm'
  gender.dispatchEvent(new Event('change'))
  await see('Check the link')
  click('Save')
  await vi.waitFor(async () => expect((await storage.readNotes()).find(n => n.id === 'm')?.grammar?.gender).toBe('m'))
  await router.push('/library')
  await see('Check grammar')
  const marked = [...root.querySelectorAll('.note-row')].filter(row => row.textContent?.includes('Check grammar'))
  expect(marked).toHaveLength(1)
  expect(marked[0]?.textContent).toContain('la livre')
  await router.push('/library/m/edit')
  await see('Check the link')
  await see('Choose the default')
})
