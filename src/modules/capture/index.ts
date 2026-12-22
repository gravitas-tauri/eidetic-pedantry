import { targetContent, type NoteGrammar } from '../../core/grammar'
import { reduceEvents } from '../../core/events'
import type { Event } from '../../core/events'
import type { Deck, LanguagePair } from '../../core/model'
import { DEFAULT_DECK_ID, samePair, validPair } from '../../core/model'
import type { Clock } from '../../core/ports/Clock'
import type { IdGenerator } from '../../core/ports/IdGenerator'
import type { Scheduler } from '../../core/scheduler'
import type { LexiconCheck } from '../../core/ports/LexiconStore'
import type { ImportLexiconData, Storage } from '../../core/storage'

export interface CaptureServices {
  storage: Storage
  scheduler: Scheduler
  clock: Clock
  ids: IdGenerator
}

export interface CaptureInput extends LanguagePair {
  targetText: string
  grammar?: NoteGrammar
  meaning: string
  context: string
  source: string
  tags?: string[]
}

export async function captureDecks(services: CaptureServices) {
  const state = reduceEvents(await services.storage.readEvents(), services.scheduler)
  return state.decks
}

export async function defaultDeck(services: CaptureServices) {
  return (await captureDecks(services)).find(deck => deck.id === DEFAULT_DECK_ID) ?? null
}

/** Save a note and its initial recognition card as one atomic operation. */
export async function addNote(input: CaptureInput, services: CaptureServices, deck?: Deck): Promise<void> {
  return addNotes([{ ...input, ...targetContent(input.targetLanguageCode, input.targetText, input.grammar) }], services, deck && { kind: 'existing', deck })
}

export interface ImportCheck extends LexiconCheck {
  link: boolean
  candidates: NonNullable<LexiconCheck['candidates']>
}

type Destination = { kind: 'existing', deck: Deck } | { kind: 'new', name: string }

export async function addNotes(inputs: readonly (CaptureInput & { check?: ImportCheck })[], services: CaptureServices, destination?: Destination): Promise<void> {
  if (!inputs.length) return
  const { targetLanguageCode, baseLanguageCode } = inputs[0]!
  const pair = { targetLanguageCode, baseLanguageCode }
  if (!validPair(pair) || inputs.some(input => !input.targetText.trim() || !input.meaning.trim() || !samePair(input, pair))) {
    throw new Error('Target text, meaning and two distinct matching languages are required')
  }

  // The adapter resolves deck creation and timestamp ordering under its write lock.
  const timestamp = services.clock.now()
  const deckId = destination?.kind === 'new' ? services.ids.generate() : destination?.deck.id ?? DEFAULT_DECK_ID
  const name = destination?.kind === 'new' ? destination.name.trim() : destination?.deck.name ?? 'Default'
  const identities = inputs.map(() => ({ noteId: services.ids.generate(), cardId: services.ids.generate() }))
  const data: ImportLexiconData = { saved: new Map(), checks: new Map() }
  const linkCount = inputs.filter(input => input.check?.link).length
  const eventIds = Array.from({ length: inputs.length * 2 + 1 + linkCount }, () => services.ids.generate()).sort()
  const base = (index: number) => ({ id: eventIds[index]!, schemaVersion: 2 as const, timestamp, reportedAt: timestamp, parentIds: [] })
  const events: Event[] = []
  events.push({ ...base(events.length), type: 'deckChanged', deck: { id: deckId, schemaVersion: 2, name, ...pair } })
  inputs.forEach((input, index) => {
    const { noteId, cardId } = identities[index]!
    events.push({ ...base(events.length), type: 'noteAdded', note: {
      id: noteId, schemaVersion: 2, targetText: input.targetText.trim(), meaning: input.meaning.trim(), deckId, tags: [...(input.tags ?? [])],
      ...(input.grammar && { grammar: { ...input.grammar } }),
      ...(input.context.trim() ? { context: input.context.trim() } : {}),
      ...(input.source.trim() ? { source: input.source.trim() } : {}),
    } })
    events.push({ ...base(events.length), type: 'cardAdded', card: {
      id: cardId, schemaVersion: 2, noteId,
      type: 'recognition',
    } })
    if (!input.check) return
    const { link, ...check } = input.check
    data.checks.set(noteId, check)
    if (!link) return
    const lexeme = check.candidates[0]!
    data.saved.set(lexeme.id, { lexeme, version: check.version, inLexicon: true })
    events.push({ ...base(events.length), type: 'noteLinked', noteId, lexemeId: lexeme.id, side: 'target', via: 'import' })
  })
  await services.storage.appendEvents(events, destination ? { ...pair, destination: destination.kind } : pair, data.checks.size ? data : undefined)
}