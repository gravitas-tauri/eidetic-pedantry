import { mergeEvents, reduceEvents, reviewOrderingTime } from '../../core/events'
import type { Card, Deck, Grade, Note, Review } from '../../core/model'
import type { Clock } from '../../core/ports/Clock'
import type { IdGenerator } from '../../core/ports/IdGenerator'
import type { Scheduler } from '../../core/scheduler'
import { defaultSession, readSessionDefaults, studyCards } from '../../core/preferences'
import type { LexiconStore } from '../../core/ports/LexiconStore'
import { selectSession } from '../../core/selection'
import type { SelectionCard, SessionSelection } from '../../core/selection'
import { planForms } from '../../core/selection/planForms'
import type { Event } from '../../core/events'
import { nextTimestamp } from '../../core/storage'
import { languagePack } from '../../core/grammar'
import { defaultPractice, objectives, objective, requested, type Objective, deckReview, selectPractice, type Practice } from '../../core/selection/practice'
import type { Lexeme } from '../../core/lexicon'
import type { Settings, Storage } from '../../core/storage'

export interface StudyServices {
  clock: Clock
  ids: IdGenerator
  scheduler: Scheduler
  linking?: { store: LexiconStore }
  storage: Storage
}

export const DEFAULT_SESSION_SETTINGS: SessionSelection = defaultSession

function validateSettings(settings: SessionSelection): void {
  if (!Number.isSafeInteger(settings.size) || settings.size < 1
    || !Number.isSafeInteger(settings.minimumNew) || settings.minimumNew < 0 || settings.minimumNew > settings.size) {
    throw new Error('Invalid session settings')
  }
}

export async function loadSessionSettings(services: StudyServices, onRecovery?: () => void): Promise<SessionSelection> {
  validateSettings(DEFAULT_SESSION_SETTINGS)
  for (let attempt = 0; attempt < 3; attempt++) {
    const stored = (await services.storage.readSettings()).studySession
    if (stored === undefined) return { ...DEFAULT_SESSION_SETTINGS }
    const settings = readSessionDefaults(stored)
    if (settings) return { ...settings }
    const defaults = { ...DEFAULT_SESSION_SETTINGS }
    if (await services.storage.recoverStudySessionSettings(stored, defaults, services.ids.generate(), services.clock.now())) {
      onRecovery?.()
      return defaults
    }
  }
  throw new Error('Session settings changed during recovery')
}

export async function saveSessionSettings(settings: SessionSelection, services: StudyServices): Promise<void> {
  validateSettings(settings)
  await services.storage.updateSetting({ key: 'studySession', value: { size: settings.size, minimumNew: settings.minimumNew } })
}

export async function changeCardVisibility(cardId: string, action: 'bury' | 'suspend' | 'resume', services: StudyServices) {
  const value = action === 'resume' ? 'active' : action === 'suspend' ? 'suspended' : nextMidnight(services.clock.now())
  return services.storage.updateSetting({ key: `cardVisibility:${cardId}`, value })
}

function nextMidnight(now: string) {
  const date = new Date(now)
  date.setHours(24, 0, 0, 0)
  return date.toISOString()
}

export interface StudySnapshot {
  readonly decisions: ReturnType<typeof selectPractice>['decisions']
  readonly words: ReadonlyMap<string, Lexeme>
  readonly matchingCards: readonly SelectionCard[]
  readonly suspended: readonly Card[]
  readonly notes: readonly Note[]
  readonly decks: readonly Deck[]
  readonly cards: readonly SelectionCard[]
  /** Active reviews of every stored card, in order of review time. */
  readonly reviews: readonly Review[]
  readonly now: string
  readonly hasStoredCards: boolean
  readonly dueNow: number
  readonly newCards: number
  readonly nextDue: string | null
}

function eligible(library: Awaited<ReturnType<Storage['readLibrary']>>, settings: Settings, now: string) {
  const matching = studyCards(library.cards, library.notes, library.decks, library.links)
  const visible = matching.filter(card => {
    const value = settings[`cardVisibility:${card.id}`]
    return value !== 'suspended' && !(typeof value === 'string' && Date.parse(value) > Date.parse(now))
  })
  return { matching, visible }
}

export async function loadPractice(services: StudyServices) {
  const [library, settings, copies, checks] = await Promise.all([
    services.storage.readLibrary(), services.storage.readSettings(),
    (services.linking?.store ?? services.storage.lexiconStore)?.savedLexemes() ?? [],
    services.linking?.store.checks() ?? new Map(),
  ])
  return { library, settings, copies, checks }
}

export function previewPractice(data: Awaited<ReturnType<typeof loadPractice>>, practice: Practice, now: string) {
  const criteria = practice.review ? deckReview(practice.decks) : practice
  const result = selectPractice(data.library, criteria, data.copies, data.checks, true)
  const all = { ...defaultPractice(), objectives: Object.keys(objectives) as Objective[] }
  const plan = planForms(data.library, result, all, data.copies)
  const { matching, visible } = eligible({ ...data.library, ...result, cards: plan.cards }, data.settings, now)
  const packs = new Map(data.library.decks.map(deck => [deck.id, languagePack(deck.targetLanguageCode)]))
  const byNote = new Map(result.notes.map(note => [note.id, packs.get(note.deckId)]))
  const counts = Object.fromEntries(all.objectives.map(key => [key, 0])) as Record<Objective, number>
  const refinements: Record<'cases' | 'adjectiveCases' | 'strengths' | 'tenses', Record<string, number>> =
    { cases: {}, adjectiveCases: {}, strengths: {}, tenses: {} }
  for (const pack of new Set(byNote.values())) {
    if (!pack) continue
    for (const key of Object.keys(pack.practice.cases ?? {})) {
      if (key !== 'nom') refinements.cases[key] = 0
      refinements.adjectiveCases[key] = 0
    }
    for (const key of Object.keys(pack.practice.strengths ?? {})) refinements.strengths[key] = 0
    for (const key of Object.keys(pack.practice.tenses)) refinements.tenses[key] = 0
  }
  function increment(group: Record<string, number>, key?: string) {
    if (key && Object.prototype.hasOwnProperty.call(group, key)) group[key] = group[key]! + 1
  }
  const notes = result.notes.filter(note => !result.selected.length || result.selected.includes(result.parts.get(note.id)!))
  const scope = new Set(notes.map(note => note.id))
  function include(card: Pick<Card, 'type' | 'noteId' | 'form'>) {
    const kind = objective(card)
    if (!kind || (kind === 'declension' && card.form?.features.startsWith('nom.'))) return false
    const parts = card.form?.features.split('.') ?? []
    if (kind === 'declension') increment(refinements.cases, parts[0])
    if (kind === 'conjugation') increment(refinements.tenses, parts[parts.indexOf('ind') + 1])
    if (kind === 'agreement') {
      increment(refinements.strengths, parts[0])
      increment(refinements.adjectiveCases, parts[1])
    }
    if (card.form || scope.has(card.noteId)) counts[kind]++
    return scope.has(card.noteId) && requested(card, criteria, byNote.get(card.noteId))
  }
  // Check exclusions without incrementing the exercise and refinement counts.
  const visibleIds = new Set(visible.map(card => card.id))
  const hidden = matching.length > visible.length && matching.some(card =>
    !visibleIds.has(card.id) && scope.has(card.noteId) && requested(card, criteria, byNote.get(card.noteId)))
  const cards = visible.filter(include)
  const missing = plan.missing.filter(include)
  return { ...result, notes, cards, missing, counts, refinements, hidden }
}

export async function generateForStart(services: StudyServices, practice: Practice) {
  let generated = false
  const { scheduler, clock, ids } = services
  await services.storage.appendStudyChanges((history, copies) => {
    const library = reduceEvents(history, scheduler)
    const result = selectPractice(library, practice, copies)
    const { missing } = planForms(library, result, practice, copies)
    if (!missing.length) return []
    generated = true
    const reportedAt = clock.now()
    const first = ids.generate()
    const timestamp = nextTimestamp(history, first, reportedAt)
    return missing.map((form, index): Event => ({
      type: 'cardAdded', id: index ? ids.generate() : first, schemaVersion: 2, timestamp, reportedAt, parentIds: [],
      card: { ...form, id: ids.generate(), schemaVersion: 2 },
    }))
  })
  return generated
}

/** Load a fresh event snapshot and classify active cards at one instant. */
export async function loadStudySnapshot(services: StudyServices, practice?: Practice): Promise<StudySnapshot> {
  const events = mergeEvents(await services.storage.readEvents(), [])
  const state = reduceEvents(events, services.scheduler)
  const now = services.clock.now()
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(now) || !Number.isFinite(Date.parse(now)) || new Date(now).toISOString() !== now) throw new Error('Invalid current timestamp')
  const reviewed = new Set(state.reviews.map(review => review.cardId))
  const settings = await services.storage.readSettings()
  const store = services.linking?.store ?? services.storage.lexiconStore
  const copies = practice && store ? await store.savedLexemes() : []
  const result = practice && selectPractice(state, practice, copies, await services.linking?.store.checks())
  const selection = result && practice
    ? { ...result, cards: planForms(state, result, practice, copies).cards }
    : state
  const { matching, visible } = eligible({ ...state, ...selection }, settings, now)
  const classify = (card: Card) => ({ card, isNew: !reviewed.has(card.id) })
  const matchingCards = matching.map(classify)
  const cards = visible.map(classify)
  const suspended = selection.cards.filter(card => settings[`cardVisibility:${card.id}`] === 'suspended')
  let dueNow = 0
  let newCards = 0
  let nextDue: string | null = null
  for (const { card, isNew } of cards) {
    const date = services.scheduler.dueDate(card.schedulingState)
    if (typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(date) || !Number.isFinite(Date.parse(date)) || new Date(date).toISOString() !== date) throw new Error('Invalid due timestamp')
    if (isNew) newCards++
    else if (date <= now) dueNow++
    else if (nextDue === null || date < nextDue) nextDue = date
  }
  return { decisions: result?.decisions ?? new Map(), words: result?.words ?? new Map(), cards, matchingCards, suspended, reviews: state.reviews, hasStoredCards: state.cards.length > 0, notes: selection.notes, decks: state.decks, now, dueNow, newCards, nextDue }
}

/** Prepare a fixed queue from a fresh snapshot. */
export async function startSession(services: StudyServices, settings?: SessionSelection, random: () => number = Math.random): Promise<readonly Card[]> {
  const selectedSettings = settings ?? await loadSessionSettings(services)
  validateSettings(selectedSettings)
  const snapshot = await loadStudySnapshot(services, deckReview([]))
  return selectSession(snapshot.cards, services.scheduler, snapshot.now, selectedSettings, random)
}

/** The device clock is earlier than this card's last review, so no interval can be calculated. */
export class ReviewClockError extends Error {
  constructor() {
    super('Review precedes the card\'s last review')
    this.name = 'ReviewClockError'
  }
}

/** Record a grade using the current event projection and actual review time. */
export async function gradeCard(cardId: string, grade: Grade, services: StudyServices): Promise<void> {
  if (!['again', 'hard', 'good', 'easy'].includes(grade)) throw new Error('Invalid grade')
  const events = mergeEvents(await services.storage.readEvents(), [])
  const { cards, reviews } = reduceEvents(events, services.scheduler)
  const card = cards.find(item => item.id === cardId)
  if (!card) throw new Error('Card does not exist')
  const timestamp = services.clock.now()
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(timestamp) || !Number.isFinite(Date.parse(timestamp)) || new Date(timestamp).toISOString() !== timestamp) throw new Error('Invalid current timestamp')
  const id = services.ids.generate()
  if (!id || events.some(event => event.id === id)) throw new Error('Invalid or duplicate event ID')
  if (reviews.some(review => review.cardId === cardId && review.timestamp > timestamp)) throw new ReviewClockError()
  await services.storage.appendEvent({ id, schemaVersion: 2, parentIds: [], timestamp: reviewOrderingTime(events, card, timestamp), type: 'cardReviewed', review: {
    id, schemaVersion: 1, cardId, timestamp, grade,
  } })
}