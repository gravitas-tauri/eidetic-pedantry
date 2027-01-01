import { makeDeckEvent, makeNoteEvents, makeReview } from './fixtures'
import type { Event } from '../src/core/events'
import { createFsrsScheduler } from '../src/infra/scheduler/fsrs'

export const scheduler = createFsrsScheduler()

export const at = (minute: number) => new Date(Date.UTC(2026, 0, 1, 12, minute)).toISOString()

export function deck(id: string, minute: number, languageCode = 'fr'): Event {
  return makeDeckEvent({ targetLanguageCode: languageCode }, id, at(minute))
}

/** A note with one recognition card, as events `${prefix}-a` and `${prefix}-b`. */
export function noteWithCard(prefix: string, minute: number): Event[] {
  return makeNoteEvents({
    timestamp: at(minute), noteEventId: `${prefix}-a`, cardEventId: `${prefix}-b`,
    note: { id: prefix, targetText: `front ${prefix}`, meaning: `back ${prefix}` },
    card: { id: `${prefix}-card` },
  })
}

/** A history whose only card has the same ID in every such history, so two of them cannot combine. */
export function withSharedCard(prefix: string, minute: number): Event[] {
  return [deck(`${prefix}-deck`, 0), ...makeNoteEvents({
    timestamp: at(minute), noteEventId: `${prefix}-a`, cardEventId: `${prefix}-b`, note: { id: prefix }, card: { id: 'shared-card' },
  })]
}

export function review(id: string, prefix: string, minute: number): Event {
  const timestamp = at(minute)
  return { id, schemaVersion: 1, timestamp, type: 'cardReviewed', review: makeReview({ id: `${id}-r`, cardId: `${prefix}-card`, timestamp }) }
}

/** A backup of `notes` notes, each reviewed once, after a French default deck. */
export function backupEvents(notes: number, prefix = 'b'): Event[] {
  const events: Event[] = [deck(`${prefix}-deck`, 1)]
  for (let i = 0; i < notes; i++) events.push(...noteWithCard(`${prefix}${i}`, 2), review(`${prefix}${i}-rev`, `${prefix}${i}`, 3))
  return events
}
