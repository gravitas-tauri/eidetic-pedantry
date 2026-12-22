import { readdirSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { reduceEvents } from '../src/core/events'
import type { Event } from '../src/core/events'
import { expectationOf, planRestore } from '../src/core/restore'
import { readJsonBackup } from '../src/infra/importExport/json'
import { createFsrsScheduler } from '../src/infra/scheduler/fsrs'
import { createMemoryStorage } from '../src/infra/storage/memory'
import { loadStats } from '../src/modules/stats/load'
import { gradeCard, loadStudySnapshot } from '../src/modules/study'

const types: Event['type'][] = ['noteAdded', 'noteEdited', 'noteDeleted', 'noteLinked', 'noteUnlinked', 'noteLinkDeclined',
  'cardAdded', 'cardReviewed', 'reviewUndone', 'deckChanged', 'deckDeleted']
const directory = 'data/backups'
const files = readdirSync(directory).filter(name => /^study-history-.*\.json$/.test(name))

it('has a sample history', () => expect(files).not.toEqual([]))

describe.each(files)('%s', file => {
  const backup = readJsonBackup(readFileSync(`${directory}/${file}`, 'utf8'))
  const now = `${file.slice('study-history-'.length, -'.json'.length)}T12:00:00.000Z`
  const scheduler = createFsrsScheduler()

  async function restored() {
    const storage = createMemoryStorage(scheduler)
    const check = planRestore({ events: [], settings: {} }, backup, scheduler)
    if (!check.ok) throw new Error(JSON.stringify(check.problem))
    expect(check.plan.conflicts).toEqual([])
    await storage.restoreBackup(backup, expectationOf(check.plan))
    let id = 0
    return { storage, scheduler, clock: { now: () => now }, ids: { generate: () => `graded-${++id}` } }
  }

  it('contains every event type in both versions', () => {
    const found = new Set(backup.events.map(event => `${event.type} ${event.schemaVersion}`))
    expect([...found].sort()).toEqual(types.flatMap(type => [`${type} 1`, `${type} 2`]).sort())
  })

  it('restores with enough history for every part of Stats', async () => {
    const { stats } = await loadStats(await restored())
    expect(stats.retention.measured).toBeGreaterThan(50)
    expect(stats.retention.remembered).toBeLessThan(stats.retention.measured)
    expect(stats.maturity.newCards).toBe(5)
    expect(Math.min(stats.maturity.learning, stats.maturity.mature)).toBeGreaterThan(20)
    expect(stats.forecast.days.every(count => count > 0)).toBe(true)
    expect(stats.forecast.later).toBeGreaterThan(0)
  })

  it('has reviews whose time and place in history disagree, and changes ahead of the clock', () => {
    const reviews = backup.events.filter(event => event.type === 'cardReviewed')
    expect(reviews.filter(event => event.review.timestamp < event.timestamp)).toHaveLength(2)
    expect(backup.events.filter(event => event.timestamp > now).map(event => event.type)).toEqual(['cardReviewed', 'noteAdded', 'cardAdded'])
    const order = reduceEvents(backup.events, scheduler).reviews.filter(item => item.cardId === 'reversed-recognition').map(item => item.id)
    expect(order).toEqual(['reversed-review-late-place', 'reversed-review-early-place'])
  })

  it('lets every due and new card be graded, despite the changes ahead', async () => {
    const services = await restored()
    const { cards, dueNow, newCards } = await loadStudySnapshot(services)
    const ready = cards.filter(({ card, isNew }) => isNew || scheduler.dueDate(card.schedulingState) <= now)
    expect(ready).toHaveLength(dueNow + newCards)
    for (const { card } of ready) await gradeCard(card.id, 'good', services)
    expect(await loadStudySnapshot(services)).toMatchObject({ dueNow: 0, newCards: 0 })
  })
})
