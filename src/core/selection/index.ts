import type { Card } from '../model'
import type { Scheduler } from '../scheduler'

export const DAILY_NEW_LIMIT = 10
export const DAILY_REVIEW_LIMIT = 100

export interface SelectionCard {
  readonly card: Card
  /** True only when the card has never had an active review. */
  readonly isNew: boolean
}

export interface SessionSelection {
  readonly size: number
  readonly minimumNew: number
}

/** Select a bounded mix of due and new cards, then shuffle the selected cards. */
export function selectSession(
  cards: readonly SelectionCard[],
  scheduler: Scheduler,
  now: string,
  settings: SessionSelection,
  random: () => number,
): Card[] {
  if (!isTimestamp(now)) throw new Error('Invalid current timestamp')
  if (!Number.isSafeInteger(settings.size) || settings.size < 1
    || !Number.isSafeInteger(settings.minimumNew) || settings.minimumNew < 0 || settings.minimumNew > settings.size) {
    throw new Error('Invalid session settings')
  }
  const ids = new Set<string>()
  const due: { card: Card, date: string }[] = []
  const fresh: { card: Card, date: string }[] = []
  for (const { card, isNew } of cards) {
    if (!card.id || ids.has(card.id)) throw new Error('Invalid or duplicate card ID')
    if (typeof isNew !== 'boolean') throw new Error('Invalid new card classification')
    ids.add(card.id)
    const date = scheduler.dueDate(card.schedulingState)
    if (!isTimestamp(date)) throw new Error('Invalid due timestamp')
    if (isNew) fresh.push({ card, date })
    else if (date <= now) due.push({ card, date })
  }
  const compare = (a: { card: Card, date: string }, b: { card: Card, date: string }) =>
    a.date < b.date ? -1 : a.date > b.date ? 1 : a.card.id < b.card.id ? -1 : a.card.id > b.card.id ? 1 : 0
  due.sort(compare)
  fresh.sort(compare)
  const reserved = Math.min(settings.minimumNew, fresh.length)
  const dueCount = Math.min(due.length, settings.size - reserved)
  const selected = fresh.slice(0, reserved)
    .concat(due.slice(0, dueCount), fresh.slice(reserved, reserved + settings.size - reserved - dueCount))
  const queue = selected.map(item => item.card)
  for (let i = queue.length - 1; i > 0; i--) {
    const value = random()
    if (!Number.isFinite(value) || value < 0 || value >= 1) throw new Error('Invalid random value')
    const j = Math.floor(value * (i + 1))
    ;[queue[i], queue[j]] = [queue[j]!, queue[i]!]
  }
  return queue
}

export interface DailyUsage {
  /** New cards introduced today. */
  readonly newCards: number
  /** Reviews of previously introduced cards today. */
  readonly reviews: number
}

/**
 * Build a session queue without reading the clock or changing cards. Due
 * previously reviewed cards come first, oldest due first; due new cards follow.
 * Equal due dates are ordered by card ID. Future cards are not selected.
 *
 * The caller supplies active-review classification and usage for the current
 * local day, including earlier sessions. A first review counts as a new card;
 * subsequent reviews count as reviews. Rebuild the queue as reviews occur to
 * respect the limits across sessions. Resolving day boundaries and undo is the
 * caller's responsibility. The limits are independent, not a combined cap.
 * Timestamps use the scheduler's canonical UTC ISO format.
 */
export function buildQueue(
  cards: readonly SelectionCard[],
  scheduler: Scheduler,
  now: string,
  usage: DailyUsage,
): Card[] {
  if (!isTimestamp(now)) throw new Error('Invalid current timestamp')
  if (!Number.isSafeInteger(usage.newCards) || usage.newCards < 0 || !Number.isSafeInteger(usage.reviews) || usage.reviews < 0) {
    throw new Error('Invalid daily usage')
  }
  const ids = new Set<string>()
  const due: { card: Card, isNew: boolean, date: string }[] = []
  for (const { card, isNew } of cards) {
    if (!card.id || ids.has(card.id)) throw new Error('Invalid or duplicate card ID')
    if (typeof isNew !== 'boolean') throw new Error('Invalid new card classification')
    ids.add(card.id)
    const date = scheduler.dueDate(card.schedulingState)
    if (!isTimestamp(date)) throw new Error('Invalid due timestamp')
    if (date <= now) due.push({ card, isNew, date })
  }
  due.sort((a, b) => Number(a.isNew) - Number(b.isNew) || (a.date < b.date ? -1 : a.date > b.date ? 1 : a.card.id < b.card.id ? -1 : a.card.id > b.card.id ? 1 : 0))
  let newRemaining = Math.max(0, DAILY_NEW_LIMIT - usage.newCards)
  let reviewRemaining = Math.max(0, DAILY_REVIEW_LIMIT - usage.reviews)
  return due.filter(item => {
    if (item.isNew) {
      if (newRemaining === 0) return false
      newRemaining--
    } else {
      if (reviewRemaining === 0) return false
      reviewRemaining--
    }
    return true
  }).map(item => item.card)
}

function isTimestamp(value: string): boolean {
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(value)
    && Number.isFinite(Date.parse(value)) && new Date(value).toISOString() === value
}