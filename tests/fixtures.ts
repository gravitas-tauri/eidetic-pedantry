import type { Event } from '../src/core/events'
import type { CardRecord, Deck, Note, Review } from '../src/core/model'
import { addNote, captureDecks, type CaptureInput, type CaptureServices } from '../src/modules/capture'
import { lexemeId, type Lexeme } from '../src/core/lexicon'

/** The ID every device gave its first deck in earlier versions of the app. */
export const LEGACY_DECK_ID = 'default'

const defaultTime = '2026-01-01T12:00:00.000Z'

export function makeDeck(overrides: Partial<Deck> = {}): Deck {
  return {
    id: LEGACY_DECK_ID, schemaVersion: 2, name: 'Default',
    targetLanguageCode: 'fr', baseLanguageCode: 'en', ...overrides,
  }
}

export function makeNote(overrides: Partial<Note> = {}): Note {
  return {
    id: 'n', schemaVersion: 2, deckId: LEGACY_DECK_ID, targetText: 'bonjour', meaning: 'hello',
    ...overrides, tags: [...(overrides.tags ?? [])],
  }
}

/** Persisted card. Selection tests supply their own scheduler state. */
export function makeCard(overrides: Partial<CardRecord> = {}): CardRecord {
  return { id: 'c', schemaVersion: 2, noteId: 'n', type: 'recognition', ...overrides }
}

export function makeReview(overrides: Partial<Review> = {}): Review {
  return { id: 'r', schemaVersion: 1, cardId: 'c', timestamp: defaultTime, grade: 'good', ...overrides }
}

export function makeCaptureInput(overrides: Partial<CaptureInput> = {}): CaptureInput {
  const { tags, ...fields } = overrides
  const { targetText, meaning } = makeNote()
  const { targetLanguageCode, baseLanguageCode } = makeDeck()
  return { targetText, meaning, targetLanguageCode, baseLanguageCode, context: '', source: '', ...fields, ...(tags && { tags: [...tags] }) }
}

/** Save a note in the first deck. With no decks, create one in the same write. */
export async function captureNote(input: CaptureInput, services: CaptureServices) {
  const [deck] = await captureDecks(services)
  await addNote(input, services, deck ? { kind: 'existing', deck } : { kind: 'new', name: 'Default' })
}

export function makeDeckEvent(deck: Partial<Deck> = {}, id = '0-deck', timestamp = '2020-01-01T00:00:00.000Z') {
  return { id, timestamp, schemaVersion: 1, type: 'deckChanged', deck: makeDeck(deck) } satisfies Event
}

/** Supply the deck separately so several notes can share one creation event.
 * For tied timestamps, the note event ID must sort before the card event ID. */
export function makeNoteEvents({
  note = {}, card = {}, timestamp = defaultTime, cardTimestamp = timestamp,
  noteEventId = '1', cardEventId = '2',
}: {
  note?: Partial<Note>
  card?: Partial<Omit<CardRecord, 'noteId'>>
  timestamp?: string
  cardTimestamp?: string
  noteEventId?: string
  cardEventId?: string
} = {}) {
  const content = makeNote(note)
  return [
    { id: noteEventId, schemaVersion: 1, timestamp, type: 'noteAdded', note: content },
    { id: cardEventId, schemaVersion: 1, timestamp: cardTimestamp, type: 'cardAdded', card: makeCard({ ...card, noteId: content.id }) },
  ] satisfies [Event, Event]
}

/** A French noun lexeme. The ID follows the lemma, part of speech and gender unless overridden. */
export function makeLexeme(overrides: Partial<Lexeme> = {}): Lexeme {
  const lemma = overrides.lemma ?? 'oasis'
  const pos = overrides.pos ?? 'noun'
  const gender = 'gender' in overrides ? overrides.gender : pos === 'noun' ? 'f' : undefined
  return {
    id: overrides.id ?? lexemeId('fr', lemma, pos, gender),
    lemma, pos, ...(gender && { gender }),
    forms: structuredClone(overrides.forms ?? (pos === 'noun' ? { pl: [`${lemma}s`] } : {})),
    tags: [...(overrides.tags ?? [])],
  }
}
