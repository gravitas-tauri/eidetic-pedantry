// @vitest-environment jsdom
import { makeDeckEvent, makeNoteEvents, makeReview } from './fixtures'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createApp, h, nextTick, shallowRef } from 'vue'
import type { Event } from '../src/core/events'
import type { Services } from '../src/app/providers'
import { servicesKey } from '../src/app/providers'
import DueSummary from '../src/app/DueSummary.vue'

let cleanup: (() => void) | undefined
afterEach(() => { cleanup?.(); cleanup = undefined; vi.useRealTimers(); vi.restoreAllMocks() })

const now = '2026-03-08T12:00:00.000Z'
const base = { schemaVersion: 1 as const, timestamp: '2026-03-01T00:00:00.000Z' }
function cardEvents(id: string): Event[] {
  return [
    makeDeckEvent(),
    ...makeNoteEvents({
      note: { id, targetText: 'front', meaning: 'back' }, card: { id },
      noteEventId: `a-${id}`, cardEventId: `b-${id}`,
      timestamp: base.timestamp,
    }),
  ]
}
function review(id: string, cardId: string): Event {
  return { ...base, id, type: 'cardReviewed', review: makeReview({ id, cardId, timestamp: base.timestamp }) }
}
function undo(id: string, reviewEventId: string): Event {
  return { ...base, id, type: 'reviewUndone', reviewEventId }
}

function mount(readEvents: () => Promise<readonly Event[]>, currentTime = () => now) {
  const services = {
    storage: { readEvents, readSettings: async () => ({}) },
    scheduler: {
      initialState: () => ({ scheduler: 'test', data: '2099-01-01T00:00:00.000Z' }),
      review: () => ({ scheduler: 'test', data: now }),
      dueDate: (state: { data: string }) => state.data,
    },
    clock: { now: currentTime },
  } as unknown as Services
  const container = document.createElement('div')
  document.body.append(container)
  const app = createApp({ render: () => h(DueSummary) })
  app.provide(servicesKey, shallowRef(services))
  app.mount(container)
  cleanup = () => { app.unmount(); container.remove() }
  return container
}

async function settle() { for (let i = 0; i < 5; i++) await nextTick() }

describe('due summary', () => {
  it('counts reviewed cards due now separately from all new cards, accounting for undo', async () => {
    const events = [
      ...cardEvents('due'), ...cardEvents('new'), ...cardEvents('undone'), ...cardEvents('partial'),
      review('c-due', 'due'), review('c-undone', 'undone'), undo('d-undone', 'c-undone'),
      review('c-partial', 'partial'), review('d-partial', 'partial'), undo('e-partial', 'd-partial'),
    ]
    const view = mount(async () => events)
    expect(view.textContent).toContain('Loading')
    await settle()
    expect(view.textContent).toContain('2 cards due now')
    expect(view.textContent).toContain('2 new cards')
    expect(view.textContent).toContain('2 learning')
    expect(view.textContent).toContain('4 total')
  })

  it('does not count future reviewed cards as due, even later today', async () => {
    const events = [...cardEvents('future'), review('c-future', 'future')]
    const view = mount(async () => events, () => '2026-03-08T11:59:59.999Z')
    await settle()
    expect(view.textContent).toContain('0 cards due now')
    expect(view.textContent).toContain('0 new cards')
  })

  it('shows empty state, handles failures, and retries', async () => {
    const failure = new Error('offline')
    const report = vi.spyOn(console, 'error').mockImplementation(() => {})
    const readEvents = vi.fn<() => Promise<readonly Event[]>>().mockRejectedValueOnce(failure).mockResolvedValue([])
    const view = mount(readEvents)
    await settle()
    expect(view.querySelector('[role="alert"]')?.textContent).toContain('Could not load card counts')
    expect(report).toHaveBeenCalledWith('[Load due cards]', failure)
    view.querySelector('button')!.click()
    await settle()
    expect(view.textContent).toContain('0 cards due now')
    expect(view.textContent).toContain('0 new cards')
  })

  it('refreshes after time passes and ignores older pending reads', async () => {
    vi.useFakeTimers()
    let resolveOld!: (events: readonly Event[]) => void
    const readEvents = vi.fn<() => Promise<readonly Event[]>>()
      .mockImplementationOnce(() => new Promise(resolve => { resolveOld = resolve }))
      .mockResolvedValue([...cardEvents('due'), review('c-due', 'due')])
    const view = mount(readEvents)
    await vi.advanceTimersByTimeAsync(60_000)
    await settle()
    expect(view.textContent).toContain('1 card due now')
    resolveOld([])
    await settle()
    expect(view.textContent).toContain('1 card due now')
  })

  it('refreshes when the page becomes visible', async () => {
    const readEvents = vi.fn<() => Promise<readonly Event[]>>()
      .mockResolvedValueOnce([])
      .mockResolvedValue([...cardEvents('new')])
    const view = mount(readEvents)
    await settle()
    expect(view.textContent).toContain('0 new cards')
    vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('visible')
    document.dispatchEvent(new window.Event('visibilitychange'))
    await settle()
    expect(view.textContent).toContain('1 new card')
  })
})