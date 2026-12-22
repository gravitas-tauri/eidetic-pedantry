import type { Review } from '../model'
import type { Scheduler } from '../scheduler'
import type { SelectionCard } from '../selection'

const DAY_MS = 86_400_000
/** A review this long after the card's previous one tests more than short-term recall. */
const MEASURED_GAP_MS = DAY_MS
export const RETENTION_DAYS = 30
/** Cards with at least this interval are mature. */
export const MATURE_DAYS = 21

export interface Stats {
  readonly retention: { readonly remembered: number, readonly measured: number }
  readonly maturity: { readonly newCards: number, readonly learning: number, readonly mature: number }
  readonly forecast: {
    /** Reviewed cards due on each day. The first day includes overdue cards. */
    readonly days: readonly number[]
    /** Reviewed cards due after the last day. */
    readonly later: number
  }
}

/**
 * Summarise the supplied cards at one instant. `reviews` are the active reviews
 * in replay order, so each card's reviews are in time order; reviews of other
 * cards are ignored. `dayEnds` are the ascending local midnights ending each
 * forecast day. All timestamps are canonical UTC ISO strings.
 */
export function calculateStats(
  cards: readonly SelectionCard[],
  reviews: readonly Review[],
  scheduler: Pick<Scheduler, 'dueDate'>,
  now: string,
  dayEnds: readonly string[],
): Stats {
  const included = new Set(cards.map(({ card }) => card.id))
  const lastReview = new Map<string, number>()
  const end = Date.parse(now)
  const start = end - RETENTION_DAYS * DAY_MS
  let remembered = 0
  let measured = 0
  for (const review of reviews) {
    if (!included.has(review.cardId)) continue
    const time = Date.parse(review.timestamp)
    const previous = lastReview.get(review.cardId)
    lastReview.set(review.cardId, time)
    if (previous === undefined || time - previous < MEASURED_GAP_MS || time < start || time > end) continue
    measured++
    if (review.grade !== 'again') remembered++
  }

  let newCards = 0
  let learning = 0
  let mature = 0
  let later = 0
  const days = dayEnds.map(() => 0)
  for (const { card } of cards) {
    const reviewedAt = lastReview.get(card.id)
    if (reviewedAt === undefined) {
      newCards++
      continue
    }
    const due = scheduler.dueDate(card.schedulingState)
    if (Date.parse(due) - reviewedAt >= MATURE_DAYS * DAY_MS) mature++
    else learning++
    const day = dayEnds.findIndex(dayEnd => due < dayEnd)
    if (day === -1) later++
    else days[day]!++
  }
  return { retention: { remembered, measured }, maturity: { newCards, learning, mature }, forecast: { days, later } }
}
