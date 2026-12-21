import { reduceEvents } from '../../core/events'
import type { Event } from '../../core/events'
import type { LanguagePair } from '../../core/model'
import { DEFAULT_DECK_ID, samePair, validPair } from '../../core/model'
import type { Clock } from '../../core/ports/Clock'
import type { IdGenerator } from '../../core/ports/IdGenerator'
import type { Scheduler } from '../../core/scheduler'
import type { Storage } from '../../core/storage'

export interface CaptureServices {
  storage: Storage
  scheduler: Scheduler
  clock: Clock
  ids: IdGenerator
}

export interface CaptureInput extends LanguagePair {
  targetText: string
  meaning: string
  context: string
  source: string
  tags?: string[]
}

export async function defaultDeck(services: CaptureServices) {
  const state = reduceEvents(await services.storage.readEvents(), services.scheduler)
  return state.decks.find(deck => deck.id === DEFAULT_DECK_ID) ?? null
}

/** Save a note and its initial recognition card as one atomic operation. */
export async function addNote(input: CaptureInput, services: CaptureServices): Promise<void> {
  return addNotes([input], services)
}

export async function addNotes(inputs: readonly CaptureInput[], services: CaptureServices): Promise<void> {
  if (!inputs.length) return
  const { targetLanguageCode, baseLanguageCode } = inputs[0]!
  const pair = { targetLanguageCode, baseLanguageCode }
  if (!validPair(pair) || inputs.some(input => !input.targetText.trim() || !input.meaning.trim() || !samePair(input, pair))) {
    throw new Error('Target text, meaning and two distinct matching languages are required')
  }

  // The adapter resolves deck creation and timestamp ordering under its write lock.
  const timestamp = services.clock.now()
  const identities = inputs.map(() => ({ noteId: services.ids.generate(), cardId: services.ids.generate() }))
  const eventIds = Array.from({ length: inputs.length * 2 + 1 }, () => services.ids.generate()).sort()
  const base = (index: number) => ({ id: eventIds[index]!, schemaVersion: 1 as const, timestamp })
  const events: Event[] = []
  events.push({ ...base(events.length), type: 'deckChanged', deck: { id: DEFAULT_DECK_ID, schemaVersion: 2, name: 'Default', ...pair } })
  inputs.forEach((input, index) => {
    const { noteId, cardId } = identities[index]!
    events.push({ ...base(events.length), type: 'noteAdded', note: {
      id: noteId, schemaVersion: 2, targetText: input.targetText.trim(), meaning: input.meaning.trim(), deckId: DEFAULT_DECK_ID, tags: [...(input.tags ?? [])],
      ...(input.context.trim() ? { context: input.context.trim() } : {}),
      ...(input.source.trim() ? { source: input.source.trim() } : {}),
    } })
    events.push({ ...base(events.length), type: 'cardAdded', card: {
      id: cardId, schemaVersion: 2, noteId,
      type: 'recognition',
    } })
  })
  await services.storage.appendEvents(events, pair)
}