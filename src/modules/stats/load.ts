import { calculateStats } from '../../core/stats'
import type { Stats } from '../../core/stats'
import { loadStudySnapshot } from '../study'
import type { StudyServices } from '../study'

const FORECAST_DAYS = 7

export interface StatsReport {
  /** Why there is nothing to report, if so. */
  readonly empty: 'noCards' | 'noMatch' | null
  readonly stats: Stats
  /** Labels for the forecast days, starting with Today. */
  readonly dayLabels: readonly string[]
}

/** Local midnights starting today and each following day. Calendar fields keep them right across clock changes. */
function midnights(now: string, count: number): Date[] {
  const today = new Date(now)
  return Array.from({ length: count }, (_, i) => new Date(today.getFullYear(), today.getMonth(), today.getDate() + i))
}

function dayLabels(dates: readonly Date[]): string[] {
  // A formatter keeps the time zone it was created in, so make one per read in case the device has moved.
  const format = new Intl.DateTimeFormat('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })
  return dates.map((date, index) => {
    if (index === 0) return 'Today'
    if (index === 1) return 'Tomorrow'
    const parts = format.formatToParts(date)
    return (['weekday', 'day', 'month'] as const).map(type => parts.find(part => part.type === type)!.value).join(' ')
  })
}

/** Read the cards matching Study preferences, including hidden cards and summarise them at one instant. */
export async function loadStats(services: StudyServices): Promise<StatsReport> {
  const { matchingCards: cards, reviews, now, hasStoredCards } = await loadStudySnapshot(services)
  const starts = midnights(now, FORECAST_DAYS + 1)
  return {
    empty: cards.length ? null : hasStoredCards ? 'noMatch' : 'noCards',
    stats: calculateStats(cards, reviews, services.scheduler, now, starts.slice(1).map(date => date.toISOString())),
    dayLabels: dayLabels(starts.slice(0, FORECAST_DAYS)),
  }
}
