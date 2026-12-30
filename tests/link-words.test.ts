// @vitest-environment jsdom
import { cleanFrench } from '../src/core/grammar/fr/clean'
import 'fake-indexeddb/auto'
import { IDBFactory } from 'fake-indexeddb'
import { afterEach, expect, it, vi } from 'vitest'
import { createApp, h, nextTick, shallowRef } from 'vue'
import { RouterView } from 'vue-router'
import { router } from '../src/app/router'
import { createServices, servicesKey } from '../src/app/providers'
import { rankCandidates } from '../src/core/lexicon'
import { readJsonBackup, writeJsonBackup } from '../src/infra/importExport/json'
import { libraryDetails } from '../src/modules/lexicon/linking'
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
    // Both words have a unique compatible match. Only a previous unlink keeps them in review.
    await storage.appendEvent({ type: 'noteUnlinked', schemaVersion: 1, id: 'clear-' + id, noteId: id, timestamp: '2026-01-01T13:00:00.000Z' })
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
  return { services, storage, store, root, see, click, focus, fetch, check, background }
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
  click('Leave unlinked')
  await see('Left unlinked')
  await focus()
  click('Undo')
  await see('Undone')
  click('Next')
  await focus()
  click('Link')
  await see('1 linked, 1 skipped')
  expect(fetch).not.toHaveBeenCalled()
  const history = await storage.readEvents()
  expect(history.slice(9).map(event => event.type)).toEqual(['noteLinked', 'noteUnlinked', 'noteUnlinked', 'noteUnlinked', 'noteLinked'])
  expect(readJsonBackup(writeJsonBackup(history, {})).events).toEqual(history)
  expect(await store.savedLexemes()).toHaveLength(2)
  expect(await storage.readLibrary()).toMatchObject({ notes: before.notes, cards: before.cards })
  const note = before.notes.find(item => item.id === 'm')!
  await storage.appendNoteDeletion(note, 'delete', history[history.length - 1]!.timestamp)
  expect((await storage.readLibrary()).links.has('m')).toBe(false)
})

it('shows only available linked words in Library rows offline without writing', async () => {
  const { storage, root, see, click, fetch } = await setup()
  click('Link')
  await see('2 of 2')
  const history = await storage.readEvents()
  await router.push('/library')
  await vi.waitFor(() => expect(root.querySelector('.note-lexeme')?.textContent).toContain('oasis: n., f.'))
  const rows = [...root.querySelectorAll('.note-row')]
  expect(rows).toHaveLength(3)
  expect(rows[0]!.querySelector('.note-lexeme')?.textContent).toContain('1 card')
  expect(rows[0]!.querySelector('[aria-label="Linked word"] svg')).not.toBeNull()
  expect(rows[1]!.querySelector('[aria-label="Linked word"]')).toBeNull()
  expect(root.textContent).toContain('3 notes of 3')
  expect(await storage.readEvents()).toEqual(history)
  expect(fetch).not.toHaveBeenCalled()
})

it('abbreviates Library word details without plural forms', () => {
  expect(libraryDetails(makeLexeme({ pos: 'noun', gender: 'n', forms: { pl: ['examples'] } }))).toBe(': n., n.')
  expect(libraryDetails(makeLexeme({ pos: 'noun', gender: 'm' }))).toBe(': n., m.')
  expect(libraryDetails(makeLexeme({ pos: 'noun', gender: 'mf' }))).toBe(': n., m./f.')
  expect(libraryDetails(makeLexeme({ pos: 'adj', gender: undefined }))).toBe(': adj.')
  expect(libraryDetails(makeLexeme({ pos: 'verb', gender: undefined }))).toBe(': v.')
})

it('offers both skipped and explicitly unlinked notes on the next visit', async () => {
  const { click, see, focus, root } = await setup()
  click('Next')
  await see('2 of 2')
  click('Leave unlinked')
  await see('1 skipped, 1 declined')
  click('Back to Library')
  await vi.waitFor(() => expect(router.currentRoute.value.name).toBe('library'))
  await router.push('/library/link-words')
  await see('1 of 2')
  await focus()
  expect(root.textContent).toContain("l'oasis (f.)")
})

it('reopens a decline and changes or unlinks without editing the note', async () => {
  const { storage, root, see, click } = await setup()
  click('Next')
  click('Leave unlinked')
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
  expect((await storage.readEvents()).slice(9).map(item => item.type)).toEqual(['noteUnlinked', 'noteLinked', 'noteLinked', 'noteUnlinked'])
})

it('keeps Check links accessible with no suggestions after removal', async () => {
  const { store, storage, see, click } = await setup()
  click('Link')
  await see('2 of 2')
  click('Link')
  await see('2 linked')
  await store.saveLexeme({ lexeme: oasis, version: '2027-01-01', inLexicon: false })
  click('Back to Library')
  await see('Check links')
  click('Check links')
  await see('No longer in the lexicon.')
  click("l'oasis (f.) · hello")
  await see('Unlink')
  await see('No longer in the lexicon.')
  expect(document.querySelector('dialog[open]')).toBeTruthy()
  click('Close')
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
  await see('Not linked.')
  expect(await storage.readEvents()).toHaveLength(10)
  expect(await store.savedLexemes()).toEqual([])
})

it.each([true, false])('keeps the original link without inheriting mismatched grammar, entry present: %s', async inLexicon => {
  const { storage, store, click, see, root } = await setup()
  click('Link')
  await see('2 of 2')
  const note = (await storage.readNotes()).find(item => item.id === 'n')!
  await store.saveLexeme({ lexeme: oasis, version, inLexicon })
  await storage.appendNoteEdit(note, { ...note, targetText: inLexicon ? "je m'en fous" : 'avoir' }, 'edit', '2026-01-02T00:00:00.000Z')
  await router.push('/library/n/edit')
  await see(inLexicon ? 'This no longer matches the target text.' : 'No longer in the lexicon.')
  expect(root.textContent).not.toContain('Noun (from linked word)')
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
  click('Next')
  await see('2 of 2')
  await see("l'oasis")
  await focus()
  click('Next')
  await see('2 skipped')
})

it('rejects a stale choice when another window changes grammar without changing the text', async () => {
  const { storage, click, see } = await setup()
  const note = (await storage.readNotes()).find(item => item.id === 'n')!
  await storage.appendNoteEdit(note, { ...note, grammar: { gender: 'f' } }, 'other', '2027-01-01T00:00:00.000Z')
  click('Link')
  await see('changed in another window')
  expect((await storage.readLibrary()).links.has('n')).toBe(false)
})

it('inherits offline, saves only overrides and restores the linked default when cleared', async () => {
  const { storage, root, see, click, fetch } = await setup()
  await router.push('/library/m/edit')
  await see('Find a word')
  click('Find a word')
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

it('shows both tenses offline as read-only reference and preserves unsaved note text', async () => {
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
  expect(root.querySelectorAll('tbody td')).toHaveLength(12)
  expect(root.querySelector('table')?.textContent).toContain('avons')
  expect(root.querySelector('table')?.textContent).toContain('avons eu')
  expect(root.querySelector('table input, table button')).toBeNull()
  expect(root.textContent).not.toContain('Generate cards')
  expect(root.textContent).not.toContain('Save card choices')
  click('Hide inflected forms')
  await vi.waitFor(() => expect(root.querySelector('table')).toBeNull())
  expect(meaning.value).toBe('unsaved draft')
  expect(await storage.readEvents()).toEqual(before)
  expect(fetch).not.toHaveBeenCalled()
})

it('keeps restored cards intact when reference data is missing', async () => {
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
  await see('The linked word is unavailable.')
  expect(root.textContent).not.toContain('Saved questions')
  expect(root.querySelector('table')).toBeNull()
  expect((await storage.readCards()).find(card => card.id === 'plural')?.form?.answers).toEqual(['oasiss'])
})

it('marks only the Library row with conflicting explicit grammar and explains how to resolve it', async () => {
  const { root, click, see, storage } = await setup()
  await router.push('/library/m/edit')
  await see('Find a word')
  click('Find a word')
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

it('revisits skipped notes without recording a decision', async () => {
  const { root, see, click, storage } = await setup()
  click('Next')
  await see('2 of 2')
  click('Previous')
  await see('1 of 2')
  expect(root.querySelector('dialog h2')?.textContent).toContain('oasis')
  expect([...(await storage.readLibrary()).links.values()].map(item => item.type)).toEqual(['noteUnlinked', 'noteUnlinked'])
})

it.each(['add', 'edit'])('looks up a draft online and saves the chosen word on %s', async mode => {
  const { services, root, storage, see, click } = await setup('empty')
  const candidates = vi.spyOn(services.lexicon!, 'candidates').mockResolvedValue({ kind: 'ok', value: [book, pound], version })
  await router.push(mode === 'add' ? '/library/add' : '/library/n/edit')
  await vi.waitFor(() => expect(root.querySelector('textarea')).toBeTruthy())
  const [target, meaning] = root.querySelectorAll('textarea')
  const enter = (field: HTMLTextAreaElement, value: string) => {
    field.value = value
    field.dispatchEvent(new Event('input', { bubbles: true }))
  }
  enter(target!, 'tour')
  enter(meaning!, 'book')
  await new Promise(resolve => setTimeout(resolve, 450))
  expect(candidates).not.toHaveBeenCalled()
  vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(true)
  window.dispatchEvent(new Event('online'))
  enter(target!, 'liv')
  await new Promise(resolve => setTimeout(resolve, 100))
  enter(target!, 'livre')
  await see('Choose word (2)')
  expect(candidates).toHaveBeenCalledTimes(1)
  click('Choose word (2)')
  await see('Link to a word?')
  click('Link')
  await see('Masculine (from linked word)')
  enter(target!, 'livre ')
  await nextTick()
  expect(root.textContent).toContain('Change word')
  expect((await storage.readLibrary()).links.size).toBe(0)
  click('Save')
  if (mode === 'add') await vi.waitFor(() => expect(router.currentRoute.value.name).toBe('library'))
  else await see('Saved.')
  const library = await storage.readLibrary()
  const note = library.notes.find(item => item.targetText === 'livre')!
  expect(note.grammar).toBeUndefined()
  expect(library.links.get(note.id)).toMatchObject({ type: 'noteLinked', lexemeId: book.id, via: 'person' })
})

it.each(['add', 'edit'])('blocks conflicting labels then saves the unique compatible match on %s', async mode => {
  const { services, root, storage, see, click } = await setup('empty')
  vi.spyOn(services.lexicon!, 'candidates').mockResolvedValue({ kind: 'ok', value: [book, pound], version })
  vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(true)
  await router.push(mode === 'add' ? '/library/add' : '/library/n/edit')
  await vi.waitFor(() => expect(root.querySelector('textarea')).toBeTruthy())
  const [target, meaning] = root.querySelectorAll('textarea')
  meaning!.value = 'pound'
  meaning!.dispatchEvent(new Event('input'))
  target!.value = 'livre (m. f.)'
  target!.dispatchEvent(new Event('input'))
  click('Save')
  await see('Conflicting gender')
  expect(await storage.readEvents()).toHaveLength(7)
  target!.value = 'livre (f.)'
  target!.dispatchEvent(new Event('input'))
  await see('Change word')
  click('Save')
  await vi.waitFor(async () => {
    const { notes, links } = await storage.readLibrary()
    const note = notes.find(item => item.targetText === 'livre')!
    expect(note?.grammar).toEqual({ gender: 'f', pos: 'noun' })
    expect(links.get(note.id)).toMatchObject({ type: 'noteLinked', lexemeId: pound.id })
  })
})

it.each(['add', 'edit'])('retains a completed conflicting lookup when going offline before %s', async mode => {
  const { services, root, storage, see, click, store } = await setup('empty')
  const maison = makeLexeme({ lemma: 'maison' })
  vi.spyOn(services.lexicon!, 'candidates').mockResolvedValue({ kind: 'ok', value: [maison], version })
  const online = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(true)
  await router.push(mode === 'add' ? '/library/add' : '/library/n/edit')
  await vi.waitFor(() => expect(root.querySelector('textarea')).toBeTruthy())
  const [target, meaning] = root.querySelectorAll('textarea')
  meaning!.value = 'house'
  meaning!.dispatchEvent(new Event('input'))
  target!.value = 'le maison'
  target!.dispatchEvent(new Event('input'))
  await see('No match fits')
  online.mockReturnValue(false)
  window.dispatchEvent(new Event('offline'))
  click('Save')
  await vi.waitFor(async () => {
    const { notes, links } = await storage.readLibrary()
    const note = notes.find(item => item.targetText === 'le maison')!
    expect((await store.checks()).get(note.id)?.candidates).toEqual([maison])
    expect(links.has(note.id)).toBe(false)
  })
})

it.each(['noteUnlinked', 'noteLinkDeclined'] as const)('preserves %s across a trimmed edit', async type => {
  const { services, root, storage, see, click } = await setup('empty')
  await storage.appendEvent({ type, id: 'keep', noteId: 'm', timestamp: '2026-02-01T00:00:00.000Z', schemaVersion: 1 })
  vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(true)
  vi.spyOn(services.lexicon!, 'candidates').mockResolvedValue({ kind: 'ok', value: [pound], version })
  await router.push('/library/m/edit')
  await vi.waitFor(() => expect(root.querySelector('textarea')).toBeTruthy())
  const [target, meaning] = root.querySelectorAll('textarea')
  target!.value = 'livre'
  target!.dispatchEvent(new Event('input'))
  await see('Change word')
  target!.value = 'la livre '
  target!.dispatchEvent(new Event('input'))
  meaning!.value = 'pound'
  meaning!.dispatchEvent(new Event('input'))
  await vi.waitFor(() => expect(root.querySelector('.draft-link')).toBeNull())
  click('Save')
  await see('Saved.')
  expect((await storage.readLibrary()).links.get('m')?.id).toBe('keep')
})

it('keeps Clear choice when a trailing space leaves the target unchanged', async () => {
  const { services, root, storage, see, click } = await setup('empty')
  const lookup = vi.spyOn(services.lexicon!, 'candidates').mockResolvedValue({ kind: 'ok', value: [book, pound], version })
  vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(true)
  await router.push('/library/n/edit')
  await vi.waitFor(() => expect(root.querySelector('textarea')).toBeTruthy())
  const target = root.querySelector('textarea')!
  target.value = 'la livre'
  target.dispatchEvent(new Event('input'))
  await see('Change word')
  click('Clear choice')
  await nextTick()
  target.value += ' '
  target.dispatchEvent(new Event('input'))
  await new Promise(resolve => setTimeout(resolve, 450))
  expect(lookup).toHaveBeenCalledOnce()
  click('Save')
  await see('Saved.')
  expect((await storage.readLibrary()).links.get('n')?.type).toBe('noteUnlinked')
})

it('undoes the last flagged correction with its hints and leaves the preceding suggestion linked', async () => {
  const { storage, store, click, see, background } = await setup('empty')
  const note = (await storage.readNotes()).find(item => item.id === 'm')!
  const grammar = { gender: 'm' }
  await storage.appendNoteEdit(note, { ...note, grammar }, 'hint', '2026-02-01T00:00:00.000Z')
  await storage.appendEvent({ id: 'old', type: 'noteLinked', noteId: 'm', lexemeId: book.id, side: 'target', via: 'import',
    schemaVersion: 1, timestamp: '2026-02-02T00:00:00.000Z' })
  await store.saveLexeme({ lexeme: book, version, inLexicon: false })
  const cleanedText = cleanFrench(note.targetText, grammar)
  if (cleanedText.kind !== 'word') throw new Error('Expected word')
  await store.saveCheck('m', { version, cleanedText, candidates: [pound], candidateIds: [pound.id] })
  await storage.appendEvent({ type: 'noteUnlinked', schemaVersion: 1, id: 'clear-n', noteId: 'n', timestamp: '2026-02-03T00:00:00.000Z' })
  const first = cleanFrench("l'oasis (f.)")
  if (first.kind !== 'word') throw new Error('Expected word')
  await store.saveCheck('n', { version, cleanedText: first, candidates: [oasis], candidateIds: [oasis.id] })
  background.busy = false
  await see('1 of 1')
  click('Link')
  await see('1 linked')
  click('la livre · hello')
  await see('Removes hints')
  click('Link')
  await see('Linked.')
  expect((await storage.readNotes()).find(item => item.id === 'm')?.grammar).toBeUndefined()
  click('Undo')
  await see('Undone')
  const current = await storage.readLibrary()
  expect(current.links.get('n')).toMatchObject({ lexemeId: oasis.id })
  expect(current.links.get('m')).toMatchObject({ lexemeId: book.id, via: 'import' })
  expect(current.notes.find(item => item.id === 'm')?.grammar).toEqual(grammar)
})
