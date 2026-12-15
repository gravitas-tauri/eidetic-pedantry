// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createApp, h, nextTick, ref } from 'vue'
import type { Card } from '../src/core/model'
import type { Services } from '../src/app/providers'
import { servicesKey } from '../src/app/providers'
import DueSummary from '../src/app/DueSummary.vue'

let cleanup: (() => void) | undefined
afterEach(() => { cleanup?.(); cleanup = undefined; vi.useRealTimers() })

function card(due: Date): Card {
  return { id: due.toISOString(), schemaVersion: 1, noteId: 'n', deckId: 'd', type: 'recognition', schedulingState: { scheduler: 'test', data: due.toISOString() } }
}

function mount(readCards: () => Promise<readonly Card[]>, now: Date) {
  const services = {
    storage: { readCards },
    scheduler: { dueDate: (state: Card['schedulingState']) => state.data as string },
    clock: { now: () => now.toISOString() },
  } as Services
  const container = document.createElement('div')
  document.body.append(container)
  const app = createApp({ render: () => h(DueSummary) })
  app.provide(servicesKey, ref(services))
  app.mount(container)
  cleanup = () => { app.unmount(); container.remove() }
  return container
}

async function settle() { await Promise.resolve(); await nextTick() }

describe('due summary', () => {
  it('counts overdue and today, including later today, without a session cap', async () => {
    const now = new Date(2026, 2, 8, 12)
    const end = new Date(2026, 2, 8, 23, 59, 59, 999)
    const tomorrow = new Date(2026, 2, 9)
    const cards = [...Array.from({ length: 110 }, (_, i) => card(new Date(now.getTime() - i * 1000))), card(end), card(tomorrow)]
    const view = mount(async () => cards, now)
    expect(view.textContent).toContain('Loading due cards')
    await settle()
    expect(view.textContent).toContain('111 cards due by the end of today')
  })

  it('shows empty state, handles failures, and retries', async () => {
    const failure = new Error('offline')
    const report = vi.spyOn(console, 'error').mockImplementation(() => {})
    const readCards = vi.fn<() => Promise<readonly Card[]>>().mockRejectedValueOnce(failure).mockResolvedValue([])
    const view = mount(readCards, new Date(2026, 0, 1, 12))
    await settle()
    expect(view.querySelector('[role="alert"]')?.textContent).toContain('Could not load due cards')
    expect(report).toHaveBeenCalledWith('[Load due cards]', failure)
    view.querySelector('button')!.click()
    await settle()
    expect(view.textContent).toContain('0 cards due')
    report.mockRestore()
  })

  it('refreshes after time passes and ignores older pending reads', async () => {
    vi.useFakeTimers()
    let resolveOld!: (cards: readonly Card[]) => void
    const now = new Date(2026, 0, 1, 12)
    const readCards = vi.fn<() => Promise<readonly Card[]>>()
      .mockImplementationOnce(() => new Promise(resolve => { resolveOld = resolve }))
      .mockResolvedValue([card(now)])
    const view = mount(readCards, now)
    await vi.advanceTimersByTimeAsync(60_000)
    await settle()
    expect(view.textContent).toContain('1 card due')
    resolveOld([])
    await settle()
    expect(view.textContent).toContain('1 card due')
  })
})