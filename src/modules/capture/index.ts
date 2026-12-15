import { reduceEvents } from '../../core/events'
import type { Event } from '../../core/events'
import { DEFAULT_DECK_ID } from '../../core/model'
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

export interface CaptureInput {
  front: string
  back: string
  languageCode: string
  context: string
  source: string
}

export async function defaultLanguage(services: CaptureServices): Promise<string | null> {
  const state = reduceEvents(await services.storage.readEvents(), services.scheduler)
  return state.decks.find(deck => deck.id === DEFAULT_DECK_ID)?.languageCode ?? null
}

/** Save a note and its initial recognition card as one atomic operation. */
export async function addNote(input: CaptureInput, services: CaptureServices): Promise<void> {
  const front = input.front.trim()
  const back = input.back.trim()
  const languageCode = input.languageCode.trim()
  if (!front || !back || !languageCode) throw new Error('Front, back and language are required')

  const log = await services.storage.readEvents()
  const deck = reduceEvents(log, services.scheduler).decks.find(item => item.id === DEFAULT_DECK_ID)
  if (deck && deck.languageCode !== languageCode) throw new Error('Language must match the default deck')

  const now = services.clock.now()
  // Events are replayed by timestamp then ID. Keep this batch after the log
  // without moving its timestamp into the future for same-millisecond saves.
  const latest = log.reduce((max, event) => event.timestamp > max ? event.timestamp : max, '')
  const timestamp = latest > now ? latest : now
  const priorId = log.filter(event => event.timestamp === timestamp).reduce((max, event) => event.id > max ? event.id : max, '')
  const noteId = services.ids.generate()
  const cardId = services.ids.generate()
  const eventIds = Array.from({ length: deck ? 2 : 3 }, () => `${priorId ? `${priorId}~` : ''}${services.ids.generate()}`).sort()
  const base = (index: number) => ({ id: eventIds[index]!, schemaVersion: 1 as const, timestamp })
  const events: Event[] = []
  if (!deck) events.push({ ...base(events.length), type: 'deckChanged', deck: { id: DEFAULT_DECK_ID, schemaVersion: 1, name: 'Default', languageCode } })
  events.push({ ...base(events.length), type: 'noteAdded', note: {
    id: noteId, schemaVersion: 1, front, back, languageCode, tags: [],
    ...(input.context.trim() ? { context: input.context.trim() } : {}),
    ...(input.source.trim() ? { source: input.source.trim() } : {}),
  } })
  events.push({ ...base(events.length), type: 'cardAdded', card: {
    id: cardId, schemaVersion: 1, noteId, deckId: DEFAULT_DECK_ID,
    type: 'recognition', schedulingState: services.scheduler.initialState(now),
  } })
  await services.storage.appendEvents(events)
}