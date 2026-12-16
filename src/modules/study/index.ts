import { mergeEvents, reduceEvents } from '../../core/events'
import type { Card, Grade } from '../../core/model'
import type { Clock } from '../../core/ports/Clock'
import type { IdGenerator } from '../../core/ports/IdGenerator'
import type { Scheduler } from '../../core/scheduler'
import { buildQueue } from '../../core/selection'
import type { Storage } from '../../core/storage'

export interface StudyServices {
  clock: Clock
  ids: IdGenerator
  scheduler: Scheduler
  storage: Storage
}

/** Prepare a queue from one event snapshot and the current local calendar day. */
export async function startSession(services: StudyServices): Promise<readonly Card[]> {
  const events = mergeEvents(await services.storage.readEvents(), [])
  const state = reduceEvents(events, services.scheduler)
  const now = services.clock.now()
  const today = new Date(now)
  const reviewed = new Set<string>()
  const usage = { newCards: 0, reviews: 0 }

  for (const review of state.reviews) {
    if (review.timestamp > now) continue
    const date = new Date(review.timestamp)
    if (date.getFullYear() === today.getFullYear() && date.getMonth() === today.getMonth() && date.getDate() === today.getDate()) {
      if (reviewed.has(review.cardId)) usage.reviews++
      else usage.newCards++
    }
    reviewed.add(review.cardId)
  }

  return buildQueue(state.cards.map(card => ({ card, isNew: !reviewed.has(card.id) })), services.scheduler, now, usage)
}

/** Record a grade using the current event projection and actual review time. */
export async function gradeCard(cardId: string, grade: Grade, services: StudyServices): Promise<void> {
  if (!['again', 'hard', 'good', 'easy'].includes(grade)) throw new Error('Invalid grade')
  const events = mergeEvents(await services.storage.readEvents(), [])
  const card = reduceEvents(events, services.scheduler).cards.find(item => item.id === cardId)
  if (!card) throw new Error('Card does not exist')
  const timestamp = services.clock.now()
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(timestamp) || !Number.isFinite(Date.parse(timestamp)) || new Date(timestamp).toISOString() !== timestamp) throw new Error('Invalid current timestamp')
  const id = services.ids.generate()
  if (!id || events.some(event => event.id === id)) throw new Error('Invalid or duplicate event ID')
  const latest = events[events.length - 1]
  if (latest && (latest.timestamp > timestamp || (latest.timestamp === timestamp && latest.id >= id))) throw new Error('Review time does not preserve event order')
  const stateBefore = structuredClone(card.schedulingState)
  const stateAfter = services.scheduler.review(structuredClone(stateBefore), grade, timestamp)
  await services.storage.appendEvent({ id, schemaVersion: 1, timestamp, type: 'cardReviewed', review: {
    id, schemaVersion: 1, cardId, timestamp, grade, stateBefore, stateAfter,
  } })
}