import 'fake-indexeddb/auto'
import { afterEach, expect, it, vi } from 'vitest'
import { reduceEvents } from '../src/core/events'
import { cardSides } from '../src/core/model'
import { formChoices } from '../src/core/model/formCard'
import { defaultPreferences, studyCards } from '../src/core/preferences'
import { planRestore } from '../src/core/restore'
import { readJsonBackup, writeJsonBackup } from '../src/infra/importExport/json'
import { createFsrsScheduler } from '../src/infra/scheduler/fsrs'
import { createIndexedDbStorage } from '../src/infra/storage/indexeddb'
import { changeCardVisibility, gradeCard, loadStudySnapshot } from '../src/modules/study'
import { makeDeckEvent, makeLexeme, makeNote, makeNoteEvents } from './fixtures'

const scheduler = createFsrsScheduler()
const note = makeNote({ targetText: 'travail', meaning: 'work' })
const lexeme = makeLexeme({ lemma: 'travail', gender: 'm', forms: { pl: ['travaux', 'travails'] } })
const saved = { lexeme, version: '2026-01-01', inLexicon: true }
const link = { type: 'noteLinked', lexemeId: lexeme.id, noteId: note.id, id: 'link',
  timestamp: '2026-01-02T00:00:00.000Z', schemaVersion: 1, side: 'target', via: 'import' } as const
const now = '2026-01-03T00:00:00.000Z'
const article = { key: 'article:def.sg', cardId: 'article', eventId: 'add-article', requested: true }
const plural = { key: 'plural:pl', cardId: 'plural', eventId: 'add-plural', requested: true }
const command = { note, linkId: link.id, lexemeId: lexeme.id, saved, now, expected: [], changes: [article, plural] }
const connections: { close(): void }[] = []
afterEach(() => {
  vi.restoreAllMocks()
  connections.splice(0).forEach(connection => connection.close())
})

async function setup(name: string) {
  const storage = await createIndexedDbStorage(scheduler, name)
  connections.push(storage)
  await storage.appendEvents([makeDeckEvent(), ...makeNoteEvents({ note }), link])
  await storage.lexiconStore.saveLexeme(saved)
  return storage
}

it('serialises overlapping requests from two windows and rejects stale or invalid batches', async () => {
  const storage = await setup('form-race')
  const other = await createIndexedDbStorage(scheduler, 'form-race')
  connections.push(other)
  const { writeFormChoices } = storage.lexiconStore
  expect(await writeFormChoices({ ...command, changes: [article, { ...plural, key: 'plural:missing' }] })).toBe(false)
  expect(await writeFormChoices({ ...command, note: { ...note, meaning: 'obsolete' } })).toBe(false)
  expect(await writeFormChoices({ ...command, linkId: 'old' })).toBe(false)
  expect(await writeFormChoices({ ...command, changes: [article, article] })).toBe(false)
  expect(await Promise.all([
    writeFormChoices({ ...command, changes: [article] }),
    other.lexiconStore.writeFormChoices(command),
  ])).toEqual([true, false])
  expect((await storage.readCards()).map(card => card.id)).toEqual(['c', 'article'])
})

it('rolls back a partial form batch and allows the original selection to be retried', async () => {
  const storage = await setup('form-rollback')
  const before = await storage.readEvents()
  const original = IDBObjectStore.prototype.add
  let calls = 0
  const spy = vi.spyOn(IDBObjectStore.prototype, 'add').mockImplementation(function (this: IDBObjectStore, ...args) {
    if (++calls === 2) throw new Error('full')
    return original.apply(this, args)
  })
  await expect(storage.lexiconStore.writeFormChoices(command)).rejects.toThrow('full')
  spy.mockRestore()
  expect(await storage.readEvents()).toEqual(before)
  expect(await storage.lexiconStore.writeFormChoices(command)).toBe(true)
  expect(await storage.readCards()).toHaveLength(3)
})

it('reuses graded questions across selection and link changes without lifting suspension', async () => {
  const storage = await setup('form-study')
  const services = { storage, scheduler, ids: { generate: () => 'grade' }, clock: { now: () => now } }
  const { writeFormChoices } = storage.lexiconStore
  expect(await writeFormChoices(command)).toBe(true)
  const initial = await storage.readCards()
  const pluralCard = initial.find(card => card.id === 'plural')!
  expect(cardSides(pluralCard, note, makeDeckEvent().deck)).toEqual({
    prompt: { text: 'travail · pluriel', code: 'fr' }, answer: { text: 'travaux, travails', code: 'fr' },
  })
  const eligible = async () => (await loadStudySnapshot(services)).cards.map(item => item.card.id)
  await gradeCard('plural', 'good', services)
  const reviewed = await storage.readCards()
  expect(reviewed.find(card => card.id === 'plural')?.schedulingState).not.toEqual(pluralCard.schedulingState)
  expect(reviewed.filter(card => card.id !== 'plural')).toEqual(initial.filter(card => card.id !== 'plural'))
  async function choose(requested: boolean) {
    const expected = formChoices(await storage.readCards(), note.id, lexeme.id)
    expect(await writeFormChoices({ ...command, expected, changes: [{ key: plural.key, eventId: String(requested), requested }] })).toBe(true)
  }
  await choose(false)
  expect(await eligible()).toEqual(['c', 'article'])
  const cleared = readJsonBackup(writeJsonBackup(await storage.readEvents(), {}, undefined, [saved]))
  const replay = reduceEvents(cleared.events, scheduler)
  expect(replay.cards).toEqual(reviewed.map(card => card.id === 'plural' ? { ...card, requested: false } : card))
  expect(studyCards(replay.cards, replay.notes, replay.decks, defaultPreferences(), replay.links)
    .map(card => card.id)).toEqual(['c', 'article'])
  await changeCardVisibility('plural', 'suspend', services)
  await choose(true)
  expect(await eligible()).toEqual(['c', 'article'])
  await changeCardVisibility('plural', 'resume', services)
  expect(await storage.readCards()).toEqual(reviewed)
  const state = await storage.readLibrary()
  expect(studyCards(state.cards, state.notes, state.decks, { ...defaultPreferences(), enabledCardTypes: ['plural'] }, state.links)).toEqual([reviewed.find(card => card.id === 'plural')])
  await storage.appendEvent({ type: 'noteUnlinked', id: 'off', noteId: note.id, schemaVersion: 1, timestamp: '2026-01-04T00:00:00.000Z' })
  expect(await eligible()).toEqual(['c'])
  await storage.appendEvent({ ...link, id: 'other', lexemeId: 'fr:livre:noun:m', timestamp: '2026-01-05T00:00:00.000Z' })
  expect(await eligible()).toEqual(['c'])
  await storage.appendEvent({ ...link, id: 'back', timestamp: '2026-01-06T00:00:00.000Z' })
  expect(await eligible()).toEqual(['c', 'article', 'plural'])
  const backup = readJsonBackup(writeJsonBackup(await storage.readEvents(), {}, undefined, [saved]))
  const restored = reduceEvents(backup.events, scheduler)
  expect(restored.cards).toEqual(reviewed)
  expect(restored.reviews).toHaveLength(1)
  expect(planRestore(backup, backup, scheduler)).toMatchObject({ ok: true, plan: { events: [] } })
  const event = backup.events.find(item => item.type === 'cardAdded' && item.card.id === 'plural')
  if (event?.type !== 'cardAdded' || !event.card.form) throw new Error('Missing generated plural')
  event.card.form.answers = []
  expect(() => readJsonBackup(JSON.stringify(backup))).toThrow()
})

it('keeps equal answers distinct and rejects duplicate logical questions in a merged backup', async () => {
  const storage = await setup('form-repeat')
  const word = makeLexeme({ lemma: 'aimer', pos: 'verb', forms: { 'ind.pres.1.sg': ['aime'], 'ind.pres.3.sg': ['aime'] } })
  const verb = makeNote({ targetText: 'aimer', meaning: 'love' })
  const copy = { ...saved, lexeme: word }
  await storage.appendNoteEdit(note, verb, 'edit', now)
  await storage.appendEvent({ ...link, id: 'verb', lexemeId: word.id, timestamp: '2026-01-04T00:00:00.000Z' })
  await storage.lexiconStore.saveLexeme(copy)
  const changes = ['1.sg', '3.sg'].map(person => ({
    key: 'conjugation:ind.pres.' + person, cardId: person, eventId: 'add-' + person, requested: true,
  }))
  const request = { ...command, note: verb, saved: copy, linkId: 'verb', lexemeId: word.id, changes }
  const store = storage.lexiconStore
  expect(await store.writeFormChoices(request)).toBe(true)
  const cards = (await storage.readCards()).filter(card => card.form)
  expect(cards.map(card => card.form?.answers)).toEqual([['aime'], ['aime']])
  expect(cards.map(card => card.id)).toEqual(['1.sg', '3.sg'])
  const events = await storage.readEvents()
  const { notes, decks, links } = await storage.readLibrary()
  const legacy = { ...cards[0]!, id: 'legacy', form: undefined, requested: undefined }
  expect(studyCards([legacy, ...cards], notes, decks, defaultPreferences(), links)).toEqual(cards)
  const duplicate = events.map(event => event.type === 'cardAdded' && event.card.id === '1.sg'
    ? { ...event, id: 'other-event', card: { ...event.card, id: 'other-card' } } : event)
  expect(planRestore({ events, settings: {} }, { events: duplicate, settings: {} }, scheduler)).toMatchObject({ ok: false, problem: { kind: 'combined', reason: 'invalidCardAddition' } })
})

it('rejects new questions for conflicting explicit grammar', async () => {
  const storage = await setup('form-conflict')
  const conflicting = { ...note, grammar: { pos: 'verb' as const } }
  await storage.appendNoteEdit(note, conflicting, 'edit', now)
  expect(await storage.lexiconStore.writeFormChoices({ ...command, note: conflicting })).toBe(false)
  expect(await storage.readCards()).toHaveLength(1)
})
