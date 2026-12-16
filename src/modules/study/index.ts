import { mergeEvents, reduceEvents } from '../../core/events'
import type { Card } from '../../core/model'
import type { Clock } from '../../core/ports/Clock'
import type { IdGenerator } from '../../core/ports/IdGenerator'
import type { Scheduler } from '../../core/scheduler'
import { buildQueue } from '../../core/selection'
import type { Storage } from '../../core/storage'

interface Services {
  clock: Clock
  ids: IdGenerator
  scheduler: Scheduler
  storage: Storage
}

/** Prepare a queue from one event snapshot and the current local calendar day. */
export async function startSession(services: Services): Promise<readonly Card[]> {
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