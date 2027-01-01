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
  const button = (text: string) => text === 'Choose' ? root.querySelector<HTMLElement>('.list-row-choose')! : [...root.querySelectorAll('button,a')].find(item => item.textContent?.trim() === text) as HTMLElement
  const click = (text: string) => button(text).click()
  const focus = () => vi.waitFor(() => expect(document.activeElement).toBe(button('Choose')))
  if (initial === 'both') {
    await see('Review grammar')
    root.querySelector<HTMLAnchorElement>('a[href$="link-words"]')!.click()
    await see('Choose')
    expect(root.querySelectorAll('article')).toHaveLength(2)
  }
  return { services, storage, store, root, see, click, focus, fetch, check, background }
}

it('links inline offline, moves focus and restores the decision with Undo', async () => {
  const { storage, store, root, see, click, focus, fetch } = await setup()
  const before = await storage.readLibrary()
  expect(root.querySelectorAll('.list-row-choose')).toHaveLength(3)
  click('Choose')
  click('Choose')
  await see('1 note')
  await focus()
  expect(document.activeElement?.closest('article')?.textContent).toContain('la livre')
  click('Undo')
  await see('Undone')
  await focus()
  expect(root.querySelectorAll('article')).toHaveLength(2)
  expect(fetch).not.toHaveBeenCalled()
  const history = await storage.readEvents()
  expect(history.slice(9).map(event => event.type)).toEqual(['noteLinked', 'noteUnlinked'])
  expect(readJsonBackup(writeJsonBackup(history, {})).events).toEqual(history)
  expect(await store.savedLexemes()).toHaveLength(1)
  expect(await storage.readLibrary()).toMatchObject({ notes: before.notes, cards: before.cards })
  const note = before.notes.find(item => item.id === 'm')!
  await storage.appendNoteDeletion(note, 'delete', history[history.length - 1]!.timestamp)
  expect((await storage.readLibrary()).links.has('m')).toBe(false)
})

it('shows only available linked words in Library rows offline without writing', async () => {
  const { storage, root, see, click, fetch } = await setup()
  click('Choose')
  await see('1 note')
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

it('stages a choice offline until Save and disables Save on reverting the draft', async () => {
  const { storage, root, see, click } = await setup()
  const before = await storage.readEvents()
  await router.push('/library/m/edit')
  await see('Choose')
  const save = root.querySelector<HTMLButtonElement>('button[type=submit]')!
  expect(save.disabled).toBe(true)
  click('Choose')
  await see('Clear choice')
  expect(save.disabled).toBe(false)
  click('Clear choice')
  await nextTick()
  expect(save.disabled).toBe(true)
  click('Choose')
  await see('Change')
  click('Change')
  await nextTick()
  root.querySelectorAll<HTMLElement>('.list-row-choose')[1]!.click()
  await nextTick()
  expect(await storage.readEvents()).toEqual(before)
  click('Save')
  await vi.waitFor(() => expect(router.currentRoute.value.name).toBe('library'))
  expect((await storage.readEvents()).slice(before.length).map(item => item.type)).toEqual(['noteLinked'])
  expect((await storage.readLibrary()).links.get('m')).toMatchObject({ lexemeId: book.id })
  await router.push('/library/m/edit')
  await see('Linked to livre: noun, masculine')
  click('Clear choice')
  await nextTick()
  click('Save')
  await vi.waitFor(() => expect(router.currentRoute.value.name).toBe('library'))
  expect((await storage.readLibrary()).links.get('m')?.type).toBe('noteUnlinked')
})

it('counts removed lexemes once and offers Clear choice inline', async () => {
  const { store, storage, see, click, root } = await setup()
  click('Choose')
  await see('1 note')
  click('Choose')
  await see('All caught up')
  await store.saveLexeme({ lexeme: oasis, version: '2027-01-01', inLexicon: false })
  await router.push('/library')
  await see('Review grammar')
  const row = root.querySelector<HTMLAnchorElement>('a[href$="link-words"]')!
  expect(row.querySelector('.list-row-detail')?.textContent).toBe('1')
  row.click()
  await see('No longer in the lexicon.')
  click('Clear choice')
  await see('Unlinked.')
  expect((await storage.readLibrary()).links.get('n')?.type).toBe('noteUnlinked')
})

it('views saved inflected forms offline without changing data, including removed words', async () => {
  const { store, storage, root, see, click, fetch } = await setup()
  click('Choose')
  await see('1 note')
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
  click('Choose')
  await see('1 note')
  await store.saveLexeme({ lexeme: { ...oasis, forms: {} }, version, inLexicon: true })
  await router.push('/library/n/edit')
  await see('View inflected forms')
  vi.spyOn(console, 'error').mockImplementation(() => {})
  const read = vi.spyOn(storage, 'readLibrary').mockRejectedValueOnce(new Error('read failed'))
  click('View inflected forms')
  await see('Could not refresh')
  click('Hide inflected forms')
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
  click('Choose')
  await see('Could not save')
  await focus()
  generate.mockRestore()
  expect(await storage.readEvents()).toEqual(log)
  expect(await store.savedLexemes()).toEqual([])
  await storage.appendEvent({ type: 'noteLinkDeclined', schemaVersion: 1, id: 'other', noteId: 'n', timestamp: '2027-01-01T00:00:00.000Z' })
  click('Choose')
  await see('changed in another window')
  await see('Not linked.')
  expect(await storage.readEvents()).toHaveLength(10)
  expect(await store.savedLexemes()).toEqual([])
})

it.each([true, false])('keeps the original link without inheriting mismatched grammar, entry present: %s', async inLexicon => {
  const { storage, store, click, see, root } = await setup()
  click('Choose')
  await see('1 note')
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

it('adds completed checks without moving focus or losing Undo', async () => {
  const { see, check, background, click, root } = await setup('livre')
  await see('Choose')
  const choice = root.querySelectorAll<HTMLElement>('.list-row-choose')[1]!
  choice.focus()
  await check('n')
  background.busy = false
  await see('2 notes')
  expect(document.activeElement).toBe(choice)
  choice.click()
  await see('Linked.')
  background.busy = true
  await nextTick()
  background.busy = false
  await see('Undo')
  click('Undo')
  await see('Undone')
  expect(root.querySelectorAll('article')).toHaveLength(2)
})

it('rejects a stale choice when another window changes grammar without changing the text', async () => {
  const { storage, click, see } = await setup()
  const note = (await storage.readNotes()).find(item => item.id === 'n')!
  await storage.appendNoteEdit(note, { ...note, grammar: { gender: 'f' } }, 'other', '2027-01-01T00:00:00.000Z')
  click('Choose')
  await see('changed in another window')
  expect((await storage.readLibrary()).links.has('n')).toBe(false)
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

it('deletes a hint, links the single compatible lexeme and restores both on Undo', async () => {
  const { storage, store, root, see, background, click } = await setup('empty')
  const original = (await storage.readNotes()).find(item => item.id === 'm')!
  const note = { ...original, targetText: 'livre', grammar: { gender: 'm' } }
  await storage.appendNoteEdit(original, note, 'hint', '2026-02-01T00:00:00.000Z')
  const cleanedText = cleanFrench(note.targetText, note.grammar)
  if (cleanedText.kind !== 'word') throw new Error('Expected word')
  await store.saveCheck('m', { version, cleanedText, candidates: [pound], candidateIds: [pound.id] })
  background.busy = false
  await see('Removes hints')
  expect(root.querySelector('.hint')?.textContent).toContain('Masculine')
  click('Delete')
  await see('Hint deleted')
  expect((await storage.readLibrary()).links.get('m')).toMatchObject({ lexemeId: pound.id })
  click('Undo')
  await see('Undone')
  expect((await storage.readNotes()).find(item => item.id === 'm')).toEqual(note)
  expect(root.querySelectorAll('article')).toHaveLength(1)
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
  expect(candidates).toHaveBeenCalledOnce()
  candidates.mockClear()
  vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(true)
  window.dispatchEvent(new Event('online'))
  enter(target!, 'liv')
  await new Promise(resolve => setTimeout(resolve, 100))
  enter(target!, 'livre')
  await see('Choose')
  expect(candidates).toHaveBeenCalledTimes(1)
  click('Choose')
  await see('Clear choice')
  enter(target!, 'livre ')
  await nextTick()
  expect(root.textContent).toContain('Change')
  expect((await storage.readLibrary()).links.size).toBe(0)
  click('Save')
  await vi.waitFor(() => expect(router.currentRoute.value.name).toBe('library'))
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
  await nextTick()
  click('Save')
  await see('Conflicting gender')
  expect(await storage.readEvents()).toHaveLength(7)
  target!.value = 'livre (f.)'
  target!.dispatchEvent(new Event('input'))
  await see('Change')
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
  await see('Change')
  target!.value = 'la livre '
  target!.dispatchEvent(new Event('input'))
  meaning!.value = 'pound'
  meaning!.dispatchEvent(new Event('input'))
  await vi.waitFor(() => expect(root.querySelector('.draft-link')).toBeNull())
  click('Save')
  await vi.waitFor(() => expect(router.currentRoute.value.name).toBe('library'))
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
  await see('Change')
  click('Clear choice')
  await nextTick()
  target.value += ' '
  target.dispatchEvent(new Event('input'))
  await new Promise(resolve => setTimeout(resolve, 450))
  expect(lookup).toHaveBeenCalledOnce()
  click('Save')
  await vi.waitFor(() => expect(router.currentRoute.value.name).toBe('library'))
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
  await see('2 notes')
  click('Choose')
  await see('1 note')
  await see('Removes hints')
  click('Choose')
  await see('All caught up')
  expect((await storage.readNotes()).find(item => item.id === 'm')?.grammar).toBeUndefined()
  click('Undo')
  await see('Undone')
  const current = await storage.readLibrary()
  expect(current.links.get('n')).toMatchObject({ lexemeId: oasis.id })
  expect(current.links.get('m')).toMatchObject({ lexemeId: book.id, via: 'import' })
  expect(current.notes.find(item => item.id === 'm')?.grammar).toEqual(grammar)
})

it('restores an explicit unlink when undoing a hint deletion that left several candidates', async () => {
  const { storage, store, see, background, click, root } = await setup('empty')
  const original = (await storage.readNotes()).find(item => item.id === 'm')!
  const note = { ...original, targetText: 'livre', grammar: { gender: 'm' } }
  await storage.appendNoteEdit(original, note, 'hint', '2026-02-01T00:00:00.000Z')
  await storage.appendEvent({ type: 'noteUnlinked', schemaVersion: 1, id: 'clear', noteId: 'm', timestamp: '2026-02-03T00:00:00.000Z' })
  const cleanedText = cleanFrench(note.targetText, note.grammar)
  if (cleanedText.kind !== 'word') throw new Error('Expected word')
  await store.saveCheck('m', { version, cleanedText, candidates: [book, pound], candidateIds: [book.id, pound.id] })
  background.busy = false
  await see('Previously unlinked')
  click('Delete')
  await see('Several lexemes match')
  click('Undo')
  await see('Undone')
  expect((await storage.readLibrary()).links.get('m')?.type).toBe('noteUnlinked')
  expect(root.querySelector('.hint')?.textContent).toContain('Masculine')
  expect(root.querySelectorAll('.list-row-choose')).toHaveLength(2)
})

it('recovers focus in the same note when a background refresh removes the focused choice', async () => {
  const { root, store, background, see } = await setup('livre')
  await see('Choose')
  const buttons = root.querySelectorAll<HTMLButtonElement>('.list-row-choose')
  buttons[0]!.focus()
  const check = (await store.checks()).get('m')!
  await store.saveCheck('m', { ...check, version: '2027-01-01', candidates: [book], candidateIds: [book.id] })
  background.busy = false
  await vi.waitFor(() => expect(root.querySelectorAll('.list-row-choose')).toHaveLength(1))
  expect(document.activeElement).toBe(buttons[1])
})

it('rejects a link-only save when another window has edited the meaning', async () => {
  const { storage, see, click, root } = await setup()
  await router.push('/library/m/edit')
  await see('Choose')
  click('Choose')
  await see('Clear choice')
  const note = (await storage.readNotes()).find(item => item.id === 'm')!
  await storage.appendNoteEdit(note, { ...note, meaning: 'new meaning' }, 'other', '2027-01-01T00:00:00.000Z')
  const history = await storage.readEvents()
  click('Save')
  await see('Reload note')
  expect(root.querySelectorAll('textarea')[1]?.value).toBe(note.meaning)
  expect(await storage.readEvents()).toEqual(history)
})

/** Open Edit note for a linked livre with its choices showing and a later dictionary refresh ready to store. */
async function editLinkedBook() {
  const context = await setup('livre')
  const { storage, store, root, see, click } = context
  await storage.appendEvent({ id: 'linked', type: 'noteLinked', noteId: 'm', lexemeId: pound.id, side: 'target', via: 'person',
    schemaVersion: 1, timestamp: '2026-02-02T00:00:00.000Z' })
  await store.saveLexeme({ lexeme: pound, version, inLexicon: true })
  await router.push('/library/m/edit')
  await see('Change')
  click('Change')
  await nextTick()
  const row = (gender: string) => [...root.querySelectorAll<HTMLElement>('.list-row-choose')]
    .find(item => item.textContent?.includes(gender))!
  const check = (await store.checks()).get('m')!
  const refresh = async (candidates: typeof check.candidates & object) => {
    await store.saveLexeme({ lexeme: pound, version: '2027-01-01', inLexicon: true })
    await store.saveCheck('m', { ...check, version: '2027-01-01', candidates, candidateIds: candidates.map(item => item.id) })
  }
  const history = await storage.readEvents()
  return { ...context, row, refresh, check, history }
}

it.each(['Save', 'Cancel'])('keeps a choice made before a dictionary refresh finishes on %s', async action => {
  const { storage, row, refresh, click, history } = await editLinkedBook()
  row(', masculine').click()
  await refresh([book, pound])
  vi.spyOn(window, 'confirm').mockReturnValue(true)
  click(action)
  await vi.waitFor(() => expect(router.currentRoute.value.name).toBe('library'))
  expect((await storage.readEvents()).length - history.length).toBe(action === 'Save' ? 1 : 0)
  expect((await storage.readLibrary()).links.get('m')).toMatchObject({ lexemeId: action === 'Save' ? book.id : pound.id })
})

it.each([
  { remaining: [pound], next: 'Choose' },
  { remaining: [], next: 'Clear choice' },
])('asks for a new choice when a refresh removes the chosen word and $remaining.length remain', async ({ remaining, next }) => {
  const { storage, root, row, refresh, click, see, history } = await editLinkedBook()
  row(', masculine').click()
  const meaning = root.querySelectorAll('textarea')[1]!
  meaning.value = 'book'
  meaning.dispatchEvent(new Event('input'))
  await refresh(remaining)
  for (let attempt = 0; attempt < 2; attempt++) {
    click('Save')
    await nextTick()
    await vi.waitFor(() => expect(root.querySelector('button[type=submit]')?.hasAttribute('aria-disabled')).toBe(false))
    await see('Nothing was saved. Choose another word')
    const target = next === 'Choose' ? row(', feminine')
      : [...root.querySelectorAll('button')].find(item => item.textContent?.trim() === next)
    await vi.waitFor(() => expect(document.activeElement).toBe(target))
    expect(root.querySelector('.grammar')?.textContent).not.toContain('Linked to')
    expect(root.querySelectorAll('.list-row-choose')).toHaveLength(remaining.length)
    expect(meaning.value).toBe('book')
    expect(await storage.readEvents()).toEqual(history)
  }
  click(next)
  await nextTick()
  click('Save')
  await vi.waitFor(() => expect(router.currentRoute.value.name).toBe('library'))
  const library = await storage.readLibrary()
  expect(library.links.get('m')).toMatchObject(remaining.length ? { lexemeId: pound.id } : { type: 'noteUnlinked' })
  expect(library.notes.find(item => item.id === 'm')?.meaning).toBe('book')
})

it('looks the word up again on Save when only the manifest is newer', async () => {
  const { services, storage, store, row, click, check } = await editLinkedBook()
  const newer = '2027-01-01'
  await store.saveLexeme({ lexeme: book, version: newer, inLexicon: true })
  vi.spyOn(services.lexicon!, 'currentManifest').mockReturnValue({ version: newer } as never)
  const lookup = vi.spyOn(services.lexicon!, 'candidates').mockResolvedValue({ kind: 'ok', value: [book, pound], version: newer })
  row(', masculine').click()
  await nextTick()
  click('Save')
  await vi.waitFor(() => expect(router.currentRoute.value.name).toBe('library'))
  expect(lookup).toHaveBeenCalledExactlyOnceWith('fr', check.cleanedText)
  expect((await storage.readLibrary()).links.get('m')).toMatchObject({ lexemeId: book.id })
  expect((await store.checks()).get('m')?.version).toBe(newer)
})

it('saves against the draft matches when the lookup on Save never answers', async () => {
  const { services, storage, row, click } = await editLinkedBook()
  vi.spyOn(services.lexicon!, 'currentManifest').mockReturnValue({ version: '2027-01-01' } as never)
  const lookup = vi.spyOn(services.lexicon!, 'candidates').mockReturnValue(new Promise(() => {}))
  row(', masculine').click()
  await nextTick()
  click('Save')
  await vi.waitFor(() => expect(router.currentRoute.value.name).toBe('library'), { timeout: 3500 })
  expect(lookup).toHaveBeenCalledOnce()
  expect((await storage.readLibrary()).links.get('m')).toMatchObject({ lexemeId: book.id })
})

it.each(['feminine', 'masculine', 'removed'])('keeps focus in Edit note when refreshed matches change around the %s choice', async focused => {
  const { storage, root, row, refresh, click } = await editLinkedBook()
  const read = storage.readLibrary.bind(storage)
  let release = () => {}
  const delay = new Promise<void>(resolve => { release = resolve })
  vi.spyOn(storage, 'readLibrary').mockImplementation(async () => { await delay; return read() })
  click('View inflected forms')
  const choice = row(focused === 'feminine' ? ', feminine' : ', masculine')
  const first = root.querySelector('.list-row-choose')
  choice.focus()
  // Swapped genders reverse the ranking for the feminine article while the IDs stay the same.
  await refresh(focused === 'removed' ? [pound] : [{ ...book, gender: 'f' }, { ...pound, gender: 'm' }])
  release()
  await vi.waitFor(() => focused === 'removed'
    ? expect(root.querySelectorAll('.list-row-choose')).toHaveLength(1)
    : expect(root.querySelector('.list-row-choose')).not.toBe(first))
  await vi.waitFor(() => expect(document.activeElement).toBe(focused === 'removed' ? first : choice))
})

it.each([0, 1])('keeps focus on choice %i when a background check reorders Review grammar', async index => {
  const { root, store, background, see } = await setup('livre')
  await see('Choose')
  const rows = root.querySelectorAll<HTMLElement>('.list-row-choose')
  rows[index]!.focus()
  const check = (await store.checks()).get('m')!
  const candidates = [...check.candidates!].reverse()
  await store.saveCheck('m', { ...check, version: '2027-01-01', candidates, candidateIds: candidates.map(item => item.id) })
  background.busy = false
  await vi.waitFor(() => expect(root.querySelector('.list-row-choose')).toBe(rows[1]))
  await nextTick()
  expect(document.activeElement).toBe(rows[index])
})
