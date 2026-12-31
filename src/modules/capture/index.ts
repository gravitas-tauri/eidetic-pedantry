import { remainingHints, rerankCheck } from '../../core/lexicon/decision'
import { languagePack, targetContent, type NoteGrammar } from '../../core/grammar'
import { reduceEvents } from '../../core/events'
import type { Event } from '../../core/events'
import type { Deck, DefaultCardType, LanguagePair } from '../../core/model'
import { DEFAULT_DECK_ID, samePair, validDefaultCardTypes, validPair } from '../../core/model'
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
  check?: ImportCheck
  targetText: string
  grammar?: NoteGrammar
  meaning: string
  context: string
  source: string
  tags?: string[]
  cardTypes?: ('recognition' | 'production')[]
}

export async function captureDecks(services: CaptureServices) {
  const state = reduceEvents(await services.storage.readEvents(), services.scheduler)
  return state.decks
}

export async function defaultDeck(services: CaptureServices) {
  return (await captureDecks(services)).find(deck => deck.id === DEFAULT_DECK_ID) ?? null
}

/** Save a note and its initial cards as one atomic operation. */
export async function addNote(input: CaptureInput, services: CaptureServices, deck?: Deck): Promise<void> {
  const content = targetContent(input.targetLanguageCode, input.targetText, input.grammar)
  if (content.error) throw new Error(content.error)
  const word = input.check?.candidates.find(item => item.id === input.check?.selectedId)
  const pack = languagePack(input.targetLanguageCode)
  if (word && pack) content.grammar = remainingHints(pack, content, word)
  const check = input.check && pack && word ? rerankCheck(pack, content, input.check) : input.check
  await addNotes([{ ...input, ...content, check }], services, deck && { kind: 'existing', deck }, true, undefined, 'person')
}

export interface ImportCheck extends LexiconCheck {
  cleared?: boolean
  link: boolean
  selectedId?: string
  candidates: NonNullable<LexiconCheck['candidates']>
}

type Destination = { kind: 'existing', deck: Deck } | { kind: 'new', name: string, cardTypes?: DefaultCardType[] }

export async function addNotes(inputs: readonly CaptureInput[], services: CaptureServices, destination?: Destination, checkDefaults = false, defaultCardTypes?: DefaultCardType[], via: 'person' | 'import' = 'import'): Promise<string | undefined> {
  if (!inputs.length) return
  const { targetLanguageCode, baseLanguageCode } = inputs[0]!
  const pair = { targetLanguageCode, baseLanguageCode }
  if (!validPair(pair) || (defaultCardTypes !== undefined && !validDefaultCardTypes(defaultCardTypes)) || (destination?.kind === 'new' && destination.cardTypes !== undefined && !validDefaultCardTypes(destination.cardTypes)) || inputs.some(input => !input.targetText.trim() || !input.meaning.trim() || !samePair(input, pair) || (input.cardTypes !== undefined && !validDefaultCardTypes(input.cardTypes)))) {
    throw new Error('Target text, meaning and two distinct matching languages are required')
  }

  // The adapter resolves deck creation and timestamp ordering under its write lock.
  const timestamp = services.clock.now()
  const deckId = destination?.kind === 'new' ? services.ids.generate() : destination?.deck.id ?? DEFAULT_DECK_ID
  const name = destination?.kind === 'new' ? destination.name.trim() : destination?.deck.name ?? 'Default'
  const identities = inputs.map(input => ({ noteId: services.ids.generate(), cards: (input.cardTypes ?? ['recognition']).map(type => ({ id: services.ids.generate(), type })) }))
  const data: ImportLexiconData = { saved: new Map(), checks: new Map() }
  const linkCount = inputs.filter(input => input.check?.link || input.check?.cleared).length
  const eventIds = Array.from({ length: inputs.length + identities.reduce((sum, item) => sum + item.cards.length, 0) + 1 + linkCount }, () => services.ids.generate()).sort()
  const base = (index: number) => ({ id: eventIds[index]!, schemaVersion: 2 as const, timestamp, reportedAt: timestamp, parentIds: [] })
  const events: Event[] = []
  const defaults: DefaultCardType[] | undefined = destination?.kind === 'existing' ? destination.deck.cardTypes : (destination?.kind === 'new' ? destination.cardTypes : defaultCardTypes) ?? ['recognition', 'production']
  events.push({ ...base(events.length), type: 'deckChanged', deck: { id: deckId, schemaVersion: 2, name, ...pair, ...(defaults && { cardTypes: [...defaults] }) } })
  inputs.forEach((input, index) => {
    const { noteId, cards } = identities[index]!
    events.push({ ...base(events.length), type: 'noteAdded', note: {
      id: noteId, schemaVersion: 2, targetText: input.targetText.trim(), meaning: input.meaning.trim(), deckId, tags: [...(input.tags ?? [])],
      ...(input.grammar && { grammar: { ...input.grammar } }),
      ...(input.context.trim() ? { context: input.context.trim() } : {}),
      ...(input.source.trim() ? { source: input.source.trim() } : {}),
    } })
    cards.forEach(card => events.push({ ...base(events.length), type: 'cardAdded', card: {
      ...card, schemaVersion: 2, noteId,
    } }))
    if (!input.check) return
    const { link, selectedId, cleared, ...check } = input.check
    data.checks.set(noteId, check)
    if (cleared) events.push({ ...base(events.length), type: 'noteUnlinked', noteId })
    if (!link) return
    const lexeme = check.candidates.find(word => word.id === selectedId)
    if (!lexeme) throw new Error('Missing selected import candidate')
    data.saved.set(lexeme.id, { lexeme, version: check.version, inLexicon: true })
    events.push({ ...base(events.length), type: 'noteLinked', noteId, lexemeId: lexeme.id, side: 'target', via })
  })
  await services.storage.appendEvents(events, { ...pair, ...(destination && { destination: destination.kind }), ...(checkDefaults && { checkDefaults }), ...(!destination && defaultCardTypes && { createDefault: true }) }, data.checks.size ? data : undefined)
  return deckId
}