import type { Event } from '../src/core/events'
import { createFsrsScheduler } from '../src/infra/scheduler/fsrs'

export const scheduler = createFsrsScheduler()

export const at = (minute: number) => new Date(Date.UTC(2026, 0, 1, 12, minute)).toISOString()

export function deck(id: string, minute: number, languageCode = 'fr'): Event {
  return { id, schemaVersion: 1, timestamp: at(minute), type: 'deckChanged', deck: { id: 'default', schemaVersion: 1, name: 'Default', languageCode } }
}

/** A note with one recognition card, as events `${prefix}-a` and `${prefix}-b`. */
export function noteWithCard(prefix: string, minute: number): Event[] {
  const timestamp = at(minute)
  return [
    { id: `${prefix}-a`, schemaVersion: 1, timestamp, type: 'noteAdded', note: { id: prefix, schemaVersion: 1, front: `front ${prefix}`, back: `back ${prefix}`, languageCode: 'fr', tags: [] } },
    { id: `${prefix}-b`, schemaVersion: 1, timestamp, type: 'cardAdded', card: { id: `${prefix}-card`, schemaVersion: 1, noteId: prefix, deckId: 'default', type: 'recognition', schedulingState: scheduler.initialState(timestamp) } },
  ]
}

export function review(id: string, prefix: string, minute: number): Event {
  const timestamp = at(minute)
  const state = scheduler.initialState(at(0))
  return { id, schemaVersion: 1, timestamp, type: 'cardReviewed', review: { id: `${id}-r`, schemaVersion: 1, cardId: `${prefix}-card`, timestamp, grade: 'good', stateBefore: state, stateAfter: scheduler.review(state, 'good', timestamp) } }
}

/** One note whose card has scheduling data the scheduler rejects, then a review of it. */
export function badSchedulingBackup(): Event[] {
  const events = backupEvents(1)
  const card = events[2]!
  if (card.type === 'cardAdded') events[2] = { ...card, card: { ...card.card, schedulingState: { scheduler: card.card.schedulingState.scheduler, data: {} } } }
  return events
}

/** A backup of `notes` notes, each reviewed once, after a French default deck. */
export function backupEvents(notes: number, prefix = 'b'): Event[] {
  const events: Event[] = [deck(`${prefix}-deck`, 1)]
  for (let i = 0; i < notes; i++) events.push(...noteWithCard(`${prefix}${i}`, 2), review(`${prefix}${i}-rev`, `${prefix}${i}`, 3))
  return events
}
