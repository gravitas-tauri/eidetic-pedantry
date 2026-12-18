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
  tags?: string[]
}

export async function defaultLanguage(services: CaptureServices): Promise<string | null> {
  const state = reduceEvents(await services.storage.readEvents(), services.scheduler)
  return state.decks.find(deck => deck.id === DEFAULT_DECK_ID)?.languageCode ?? null
}

/** Save a note and its initial recognition card as one atomic operation. */
export async function addNote(input: CaptureInput, services: CaptureServices): Promise<void> {
  return addNotes([input], services)
}

export async function addNotes(inputs: readonly CaptureInput[], services: CaptureServices): Promise<void> {
  if (!inputs.length) return
  const languageCode = inputs[0]!.languageCode.trim()
  if (!languageCode || inputs.some(input => !input.front.trim() || !input.back.trim() || input.languageCode.trim() !== languageCode)) throw new Error('Front, back and matching language are required')

  const log = await services.storage.readEvents()
  const deck = reduceEvents(log, services.scheduler).decks.find(item => item.id === DEFAULT_DECK_ID)
  if (deck && deck.languageCode !== languageCode) throw new Error('Language must match the default deck')

  const now = services.clock.now()
  // Replay orders by timestamp then ID. Advance a logical millisecond when
  // necessary, including after clock rollback, without nesting previous IDs.
  // The event timestamp can therefore be ahead of the actual capture time.
  const latest = log.reduce((max, event) => event.timestamp > max ? event.timestamp : max, '')
  if (latest >= now && latest === '9999-12-31T23:59:59.999Z') throw new Error('Cannot advance event timestamp')
  const timestamp = latest >= now ? new Date(Date.parse(latest) + 1).toISOString() : now
  const identities = inputs.map(() => ({ noteId: services.ids.generate(), cardId: services.ids.generate() }))
  const eventIds = Array.from({ length: inputs.length * 2 + (deck ? 0 : 1) }, () => services.ids.generate()).sort()
  const base = (index: number) => ({ id: eventIds[index]!, schemaVersion: 1 as const, timestamp })
  const events: Event[] = []
  if (!deck) events.push({ ...base(events.length), type: 'deckChanged', deck: { id: DEFAULT_DECK_ID, schemaVersion: 1, name: 'Default', languageCode } })
  inputs.forEach((input, index) => {
    const { noteId, cardId } = identities[index]!
    events.push({ ...base(events.length), type: 'noteAdded', note: {
      id: noteId, schemaVersion: 1, front: input.front.trim(), back: input.back.trim(), languageCode, tags: [...(input.tags ?? [])],
      ...(input.context.trim() ? { context: input.context.trim() } : {}),
      ...(input.source.trim() ? { source: input.source.trim() } : {}),
    } })
    events.push({ ...base(events.length), type: 'cardAdded', card: {
      id: cardId, schemaVersion: 1, noteId, deckId: DEFAULT_DECK_ID,
      type: 'recognition', schedulingState: services.scheduler.initialState(now),
    } })
  })
  await services.storage.appendEvents(events)
}