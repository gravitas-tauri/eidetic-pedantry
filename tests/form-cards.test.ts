import 'fake-indexeddb/auto'
import { afterEach, expect, it, vi } from 'vitest'
import { reduceEvents } from '../src/core/events'
import { cardSides } from '../src/core/model'
import { defaultPractice, type Objective } from '../src/core/selection/practice'
import { defaultPreferences, studyCards } from '../src/core/preferences'
import { planRestore } from '../src/core/restore'
import { readJsonBackup, writeJsonBackup } from '../src/infra/importExport/json'
import { createFsrsScheduler } from '../src/infra/scheduler/fsrs'
import { createIndexedDbStorage } from '../src/infra/storage/indexeddb'
import { generateForStart, changeCardVisibility, gradeCard, loadPractice, loadStudySnapshot, previewPractice } from '../src/modules/study'
import { makeDeckEvent, makeLexeme, makeNote, makeNoteEvents } from './fixtures'

const scheduler = createFsrsScheduler()
const note = makeNote({ targetText: 'travail', meaning: 'work' })
const lexeme = makeLexeme({ lemma: 'travail', gender: 'm', forms: { pl: ['travaux', 'travails'] } })
const saved = { lexeme, version: '2026-01-01', inLexicon: true }
const link = { type: 'noteLinked', lexemeId: lexeme.id, noteId: note.id, id: 'link',
  timestamp: '2026-01-02T00:00:00.000Z', schemaVersion: 1, side: 'target', via: 'import' } as const
const now = '2026-01-03T00:00:00.000Z'
function generate(storage: Awaited<ReturnType<typeof createIndexedDbStorage>>, objectives: Objective[] = ['gender', 'plural']) {
  let id = 0
  const ids = { generate: () => 'generated-' + ++id }
  return generateForStart({ storage, scheduler, ids, clock: { now: () => now } }, { ...defaultPractice(), objectives })
}
const connections: { close(): void }[] = []
afterEach(() => {
  vi.restoreAllMocks()
  connections.splice(0).forEach(connection => connection.close())
})

async function setup(name: string, source = note) {
  const storage = await createIndexedDbStorage(scheduler, name)
  connections.push(storage)
  await storage.appendEvents([makeDeckEvent(), ...makeNoteEvents({ note: source }), link])
  await storage.lexiconStore.saveLexeme(saved)
  return storage
}

it('serialises overlapping starts from two windows using the current link', async () => {
  const storage = await setup('form-race')
  const other = await createIndexedDbStorage(scheduler, 'form-race')
  connections.push(other)
  await Promise.all([generate(storage), generate(other)])
  expect((await storage.readCards()).map(card => card.type)).toEqual(['recognition', 'article', 'plural'])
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
  await expect(generate(storage)).rejects.toThrow('full')
  spy.mockRestore()
  expect(await storage.readEvents()).toEqual(before)
  await generate(storage)
  expect(await storage.readCards()).toHaveLength(3)
})

it('reuses graded questions across selection and link changes without lifting suspension', async () => {
  const storage = await setup('form-study')
  const services = { storage, scheduler, ids: { generate: () => 'grade' }, clock: { now: () => now } }
  await generate(storage)
  const initial = await storage.readCards()
  const pluralCard = initial.find(card => card.type === 'plural')!
  const plural = pluralCard.id
  const article = initial.find(card => card.type === 'article')!.id
  expect(cardSides(pluralCard, note, makeDeckEvent().deck)).toEqual({
    prompt: { text: 'travail · pluriel', code: 'fr' }, answer: { text: 'travaux, travails', code: 'fr' },
  })
  const eligible = async () => (await loadStudySnapshot(services)).cards.map(item => item.card.id)
  await gradeCard(plural, 'good', services)
  const reviewed = await storage.readCards()
  expect(reviewed.find(card => card.id === plural)?.schedulingState).not.toEqual(pluralCard.schedulingState)
  expect(reviewed.filter(card => card.id !== plural)).toEqual(initial.filter(card => card.id !== plural))
  await storage.appendEvent({ id: 'legacy-choice', schemaVersion: 2, timestamp: '2026-01-03T00:01:00.000Z',
    reportedAt: now, parentIds: [], type: 'formChoiceChanged', cardId: plural, requested: false })
  expect(await eligible()).toEqual(['c', article, plural])
  const cleared = readJsonBackup(writeJsonBackup(await storage.readEvents(), {}, undefined, [saved]))
  const replay = reduceEvents(cleared.events, scheduler)
  expect(replay.cards).toEqual(reviewed.map(card => card.id === plural ? { ...card, requested: false } : card))
  expect(studyCards(replay.cards, replay.notes, replay.decks, defaultPreferences(), replay.links)
    .map(card => card.id)).toEqual(['c', article, plural])
  await changeCardVisibility(plural, 'suspend', services)
  await generate(storage)
  expect(await eligible()).toEqual(['c', article])
  await changeCardVisibility(plural, 'resume', services)
  expect(await storage.readCards()).toEqual(replay.cards)
  const state = await storage.readLibrary()
  expect(studyCards(state.cards, state.notes, state.decks, { ...defaultPreferences(), enabledCardTypes: ['plural'] }, state.links)).toEqual([replay.cards.find(card => card.id === plural)])
  await storage.appendEvent({ type: 'noteUnlinked', id: 'off', noteId: note.id, schemaVersion: 1, timestamp: '2026-01-04T00:00:00.000Z' })
  expect(await eligible()).toEqual(['c'])
  await storage.appendEvent({ ...link, id: 'other', lexemeId: 'fr:livre:noun:m', timestamp: '2026-01-05T00:00:00.000Z' })
  expect(await eligible()).toEqual(['c'])
  await storage.appendEvent({ ...link, id: 'back', timestamp: '2026-01-06T00:00:00.000Z' })
  expect(await eligible()).toEqual(['c', article, plural])
  const backup = readJsonBackup(writeJsonBackup(await storage.readEvents(), {}, undefined, [saved]))
  const restored = reduceEvents(backup.events, scheduler)
  expect(restored.cards).toEqual(replay.cards)
  expect(restored.reviews).toHaveLength(1)
  expect(planRestore(backup, backup, scheduler)).toMatchObject({ ok: true, plan: { events: [] } })
  const event = backup.events.find(item => item.type === 'cardAdded' && item.card.id === plural)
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
  await generate(storage, ['conjugation'])
  const cards = (await storage.readCards()).filter(card => card.form)
  expect(cards.map(card => card.form?.answers)).toEqual([['aime'], ['aime']])
  expect(new Set(cards.map(card => card.id)).size).toBe(2)
  const events = await storage.readEvents()
  const { notes, decks, links } = await storage.readLibrary()
  const legacy = { ...cards[0]!, id: 'legacy', form: undefined, requested: undefined }
  expect(studyCards([legacy, ...cards], notes, decks, defaultPreferences(), links)).toEqual(cards)
  const duplicate = events.map(event => event.type === 'cardAdded' && event.card.id === cards[0]!.id
    ? { ...event, id: 'other-event', card: { ...event.card, id: 'other-card' } } : event)
  expect(planRestore({ events, settings: {} }, { events: duplicate, settings: {} }, scheduler)).toMatchObject({ ok: false, problem: { kind: 'combined', reason: 'invalidCardAddition' } })
})

it('rejects new questions for conflicting explicit grammar', async () => {
  const storage = await setup('form-conflict')
  const conflicting = { ...note, grammar: { pos: 'verb' as const } }
  await storage.appendNoteEdit(note, conflicting, 'edit', now)
  await generate(storage, ['conjugation'])
  expect(await storage.readCards()).toHaveLength(1)
})

it('keeps a studied plural when a refresh removes the spelling used to link the note', async () => {
  const storage = await setup('plural-refresh', { ...note, targetText: 'travaux', grammar: { number: 'pl' } })
  const services = { storage, scheduler, ids: { generate: () => 'grade' }, clock: { now: () => now } }
  await generate(storage, ['plural'])
  const plural = (await storage.readCards()).find(card => card.type === 'plural')!
  await gradeCard(plural.id, 'good', services)
  const studied = (await storage.readCards()).find(card => card.id === plural.id)!
  const events = await storage.readEvents()
  await storage.lexiconStore.saveLexeme({ ...saved, version: '2026-02-01', lexeme: { ...lexeme, forms: {} } })
  const practice = { ...defaultPractice(), objectives: ['plural', 'gender'] as Objective[] }
  const preview = previewPractice(await loadPractice(services), practice, now)
  expect(preview.cards).toEqual([studied])
  expect(preview.missing).toEqual([])
  await generate(storage)
  expect((await loadStudySnapshot(services, practice)).cards.map(item => item.card)).toEqual([studied])
  expect(await storage.readEvents()).toEqual(events)
})

it('refreshes a historical plural prompt and answers together and restores both when evidence disappears', async () => {
  const storage = await setup('historical-plural')
  const services = { storage, scheduler, ids: { generate: () => 'plural-review' }, clock: { now: () => now } }
  const practice = { ...defaultPractice(), objectives: ['plural'] as Objective[] }
  const original = { lexemeId: lexeme.id, features: 'pl', prompt: 'Pluriel de travail', answers: ['travaux'] }
  await storage.appendEvent({
    type: 'cardAdded', id: 'plural-added', timestamp: now, reportedAt: now, schemaVersion: 2, parentIds: [],
    card: { id: 'plural-card', schemaVersion: 2, noteId: note.id, type: 'plural', form: original },
  })
  await gradeCard('plural-card', 'good', services)
  const history = await storage.readEvents()
  const stored = (await storage.readCards()).find(card => card.id === 'plural-card')!

  async function checkWording(form: typeof original) {
    const expected = { ...stored, form }
    const preview = previewPractice(await loadPractice(services), practice, now)
    expect(preview.cards).toEqual([expected])
    expect(preview.missing).toEqual([])
    expect(await generateForStart(services, practice)).toBe(false)
    expect((await loadStudySnapshot(services, practice)).cards).toEqual([{ card: expected, isNew: false }])
  }

  await checkWording({ ...original, prompt: 'travail · pluriel', answers: ['travaux', 'travails'] })
  await storage.lexiconStore.saveLexeme({ ...saved, lexeme: { ...lexeme, forms: {} }, version: '2026-01-04' })
  await checkWording(original)
  expect(await storage.readEvents()).toEqual(history)
})
