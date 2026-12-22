// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createApp, h, nextTick } from 'vue'
import { createMemoryHistory, createRouter } from 'vue-router'
import type { Event } from '../src/core/events'
import type { Grade } from '../src/core/model'
import { defaultPreferences } from '../src/core/preferences'
import { StatsPage } from '../src/modules/stats'
import { loadStudySnapshot } from '../src/modules/study'
import type { StudyServices } from '../src/modules/study'
import { reportError } from '../src/shared/reportError'
import { stubRoutes } from './app-routes'
import { makeDeckEvent, makeNoteEvents, makeReview } from './fixtures'

vi.mock('../src/shared/reportError', () => ({ reportError: vi.fn() }))

let cleanup = () => {}
afterEach(() => { cleanup(); cleanup = () => {}; vi.restoreAllMocks(); vi.mocked(reportError).mockClear() })
const flush = async () => { for (let i = 0; i < 12; i++) { await Promise.resolve(); await nextTick() } }

// Noon local time on Tuesday 22 December, whatever the machine's time zone.
const now = new Date(2026, 11, 22, 12).toISOString()
const at = (days: number) => new Date(Date.parse(now) + days * 86_400_000).toISOString()

/** Events for cards whose due dates are chosen by the test. Addition times are unique, so the stub scheduler can tell cards apart. */
function history() {
  const dues = new Map<string, string>()
  const events: Event[] = [makeDeckEvent()]
  let n = 0
  return {
    dues, events,
    add({ due = 0, reviews = [] }: { due?: number, reviews?: [days: number, grade?: Grade][] } = {}) {
      const id = `c${n++}`
      const timestamp = new Date(Date.parse(at(-100)) + n).toISOString()
      dues.set(timestamp, at(due))
      events.push(...makeNoteEvents({ note: { id }, card: { id }, noteEventId: `1-${id}`, cardEventId: `2-${id}`, timestamp }))
      for (const [days, grade] of reviews) {
        const review = makeReview({ id: `3-${id}-${days}`, cardId: id, timestamp: at(days), ...(grade && { grade }) })
        events.push({ id: review.id, schemaVersion: 1, timestamp: review.timestamp, type: 'cardReviewed', review })
      }
    },
  }
}

function setup({ dues, events }: ReturnType<typeof history>, preferences?: object) {
  const write = vi.fn()
  const readEvents = vi.fn<() => Promise<Event[]>>().mockImplementation(async () => events)
  const services = {
    clock: { now: () => now }, ids: { generate: write },
    scheduler: {
      initialState: (time: string) => ({ scheduler: 'test', data: dues.get(time)! }),
      review: (state: unknown) => state,
      dueDate: (state: { data: string }) => state.data,
    },
    storage: { readEvents, readSettings: async () => ({ preferences }), appendEvent: write, updateSetting: write },
  } as unknown as StudyServices
  return { services, readEvents, write }
}

async function mount(services: StudyServices) {
  const router = createRouter({ history: createMemoryHistory(), routes: stubRoutes({ render: () => null }) })
  await router.push('/study/stats')
  const element = document.createElement('div')
  document.body.append(element)
  const app = createApp({ render: () => h(StatsPage, { services }) }).use(router)
  app.mount(element)
  cleanup = () => { app.unmount(); element.remove() }
  return { element, router }
}

const text = (element: Element) => element.textContent!.replace(/\s+/g, ' ').trim()
const figures = (element: Element) => [...element.querySelectorAll('.maturity li')].map(text)
const rows = (element: Element) => [...element.querySelectorAll('tbody tr')].map(row => [...row.children].map(text))
function returnToPage() {
  vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('visible')
  document.dispatchEvent(new window.Event('visibilitychange'))
}

describe('stats page', () => {
  it('shows retention, maturity and the forecast without writing (J1, scenario 1)', async () => {
    const log = history()
    for (let i = 0; i < 40; i++) log.add()
    // 45 of the 55 cards due later have an interval of 28 days; every other card's is under 21.
    const due = [24, 9, 12, 6, 15, 8, 11].flatMap((count, day) => Array<number>(count).fill(day))
      .concat(Array<number>(10).fill(10), Array<number>(45).fill(25))
    // 74 cards with two measured reviews and 66 with one make 214, of which 27 are Again.
    due.forEach((days, i) => log.add({ due: days, reviews: i < 74 ? [[-9], [-6, i < 27 ? 'again' : 'good'], [-3]] : [[-9], [-3]] }))
    const { services, write } = setup(log)
    const { element } = await mount(services)
    expect(element.querySelector('[role="status"]')?.textContent).toContain('Loading stats…')
    await flush()
    expect(text(element)).toContain('87%')
    expect(text(element)).toContain('You remembered 187 of 214 reviews in the last 30 days.')
    expect(figures(element)).toEqual(['40 new', '95 learning', '45 mature'])
    expect(rows(element)).toEqual([
      ['Today', '24'], ['Tomorrow', '9'], ['Thu 24 Dec', '12'], ['Fri 25 Dec', '6'],
      ['Sat 26 Dec', '15'], ['Sun 27 Dec', '8'], ['Mon 28 Dec', '11'], ['Later', '55'],
    ])
    const bars = [...element.querySelectorAll<HTMLElement>('.bar')]
    expect(bars).toHaveLength(7)
    expect(bars[0]!.style.width).toBe('100%')
    expect(bars[1]!.style.width).toBe('37.5%')
    expect(write).not.toHaveBeenCalled()
  })

  it('shows 0 without a bar for a day with nothing due', async () => {
    const log = history()
    log.add({ due: 30, reviews: [[-1]] })
    const { element } = await mount(setup(log).services)
    await flush()
    expect(rows(element).map(row => row[1])).toEqual(['0', '0', '0', '0', '0', '0', '0', '1'])
    expect(element.querySelector('.bar')).toBeNull()
  })

  it('covers the cards Study can select when a language or card type is disabled (scenario 5)', async () => {
    const log = history()
    log.add({ due: 2, reviews: [[-9], [-3]] })
    log.add()
    log.events.push(makeDeckEvent({ id: 'de', name: 'German', targetLanguageCode: 'de' }, '0-de'),
      ...makeNoteEvents({ note: { id: 'g', deckId: 'de' }, card: { id: 'g' }, noteEventId: '1-g', cardEventId: '2-g', timestamp: at(-50) }),
      { id: '3-p', schemaVersion: 1, timestamp: at(-49), type: 'cardAdded', card: { id: 'p', schemaVersion: 2, noteId: 'c0', type: 'production' } })
    log.dues.set(at(-50), at(1)).set(at(-49), at(1))
    for (const cardId of ['g', 'p']) {
      for (const days of [-8, -4]) log.events.push({ id: `4-${cardId}${days}`, schemaVersion: 1, timestamp: at(days), type: 'cardReviewed', review: makeReview({ id: `4-${cardId}${days}`, cardId, timestamp: at(days) }) })
    }
    const all = await mount(setup(log).services)
    await flush()
    expect(figures(all.element)).toEqual(['1 new', '3 learning', '0 mature'])
    cleanup()

    const { services } = setup(log, { ...defaultPreferences(), activeLanguages: ['fr'], enabledCardTypes: ['recognition'] })
    const { element } = await mount(services)
    await flush()
    expect(figures(element)).toEqual(['1 new', '1 learning', '0 mature'])
    expect((await loadStudySnapshot(services)).cards).toHaveLength(2)
    expect(text(element)).toContain('You remembered 1 of 1 review in the last 30 days.')
    expect(rows(element).map(row => row[1])).toEqual(['0', '0', '1', '0', '0', '0', '0', '0'])
  })

  it('reports a failed read, keeps focus on the page through retries and recovers (E1, scenario 7)', async () => {
    const log = history()
    log.add()
    const { services, readEvents } = setup(log)
    readEvents.mockRejectedValueOnce(new Error('first')).mockRejectedValueOnce(new Error('second'))
    const { element } = await mount(services)
    await flush()
    expect(element.querySelector('[role="alert"]')?.textContent).toContain('Could not load stats.')
    expect(element.querySelector('h2')).toBeNull()
    expect(document.activeElement).toBe(document.body)

    element.querySelector('button')!.click()
    await nextTick()
    await nextTick()
    expect(document.activeElement?.textContent).toContain('Loading stats…')
    await flush()
    expect(document.activeElement?.textContent?.trim()).toBe('Try again')
    expect(reportError).toHaveBeenCalledTimes(2)

    element.querySelector('button')!.click()
    await flush()
    expect(document.activeElement?.textContent?.trim()).toBe('Retention')
    expect(element.querySelector('[role="alert"]')).toBeNull()
  })

  it('moves focus on when returning to the page replaces a focused Try again (E1, E6)', async () => {
    const { services, readEvents } = setup(history())
    readEvents.mockRejectedValueOnce(new Error('first'))
    const { element } = await mount(services)
    await flush()
    element.querySelector('button')!.focus()
    returnToPage()
    await flush()
    expect(document.activeElement?.textContent?.trim()).toBe('Add a note to start studying.')
  })

  it('offers Add a note without cards (E2, scenario 8)', async () => {
    const { element, router } = await mount(setup(history()).services)
    await flush()
    expect(text(element)).toBe('Add a note to start studying. Add a note')
    element.querySelector('a')!.click()
    await vi.waitFor(() => expect(router.currentRoute.value.name).toBe('note-add'))
  })

  it('offers Settings when no card matches (E3, scenario 9)', async () => {
    const log = history()
    log.add()
    const { element, router } = await mount(setup(log, { ...defaultPreferences(), activeLanguages: ['de'] }).services)
    await flush()
    expect(text(element)).toBe('No cards match your settings. Settings')
    element.querySelector('a')!.click()
    await vi.waitFor(() => expect(router.currentRoute.value.name).toBe('settings'))
  })

  it('shows no percentage without measured reviews (E4, scenario 10)', async () => {
    const log = history()
    log.add({ due: 1, reviews: [[-1]] })
    const { element } = await mount(setup(log).services)
    await flush()
    expect(text(element)).toContain('Not enough reviews yet.')
    expect(text(element)).not.toContain('%')
    expect(figures(element)).toEqual(['0 new', '1 learning', '0 mature'])
    expect(rows(element)[1]).toEqual(['Tomorrow', '1'])
  })

  it('shows no forecast rows when every card is new (E5, scenario 11)', async () => {
    const log = history()
    for (let i = 0; i < 5; i++) log.add()
    const { element } = await mount(setup(log).services)
    await flush()
    expect(figures(element)).toEqual(['5 new', '0 learning', '0 mature'])
    expect(text(element)).toContain('No reviews scheduled yet.')
    expect(element.querySelector('table')).toBeNull()
  })

  it('refreshes in place on return and shows a failed refresh (E6, scenario 12)', async () => {
    const log = history()
    log.add()
    const { services, readEvents } = setup(log)
    const { element } = await mount(services)
    await flush()
    const outside = document.body.appendChild(document.createElement('button'))
    outside.focus()
    log.add()
    returnToPage()
    await nextTick()
    expect(figures(element)[0]).toBe('1 new')
    expect(element.querySelector('[role="status"]')).toBeNull()
    await flush()
    expect(figures(element)[0]).toBe('2 new')
    expect(document.activeElement).toBe(outside)

    readEvents.mockRejectedValueOnce(new Error('later'))
    returnToPage()
    await flush()
    expect(text(element)).toContain('Could not load stats.')
    expect(element.querySelector('.maturity')).toBeNull()
    expect(document.activeElement).toBe(outside)
    outside.remove()
  })

  it('ignores a result that arrives after a newer one', async () => {
    const log = history()
    log.add()
    const { services, readEvents } = setup(log)
    let fail!: (cause: Error) => void
    readEvents.mockImplementationOnce(() => new Promise((_, reject) => { fail = reject }))
    const { element } = await mount(services)
    returnToPage()
    await flush()
    fail(new Error('old'))
    await flush()
    expect(figures(element)[0]).toBe('1 new')
    expect(element.querySelector('[role="alert"]')).toBeNull()
  })

  it('stops after leaving while loading (scenario 13)', async () => {
    const { services, readEvents } = setup(history())
    let resolve!: (events: Event[]) => void
    readEvents.mockImplementationOnce(() => new Promise(done => { resolve = done }))
    const warn = vi.spyOn(console, 'warn')
    await mount(services)
    cleanup()
    cleanup = () => {}
    resolve([])
    await flush()
    returnToPage()
    await flush()
    expect(readEvents).toHaveBeenCalledTimes(1)
    expect(warn).not.toHaveBeenCalled()
  })
})
