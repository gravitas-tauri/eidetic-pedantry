// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest'
import { createApp, nextTick, shallowRef } from 'vue'
import { createMemoryHistory, createRouter } from 'vue-router'
import SettingsTools from '../src/app/SettingsTools.vue'
import { servicesKey, type Services } from '../src/app/providers'
import { fetchLexicon } from '../src/infra/lexicon/fetchLexicon'
import { backgroundChecks } from '../src/modules/lexicon'
import { makeDeck } from './fixtures'
import { stubRoutes } from './app-routes'

let cleanup = () => {}
afterEach(() => cleanup())

async function mount(targetLanguageCode: string) {
  const online = vi.fn(() => false)
  const fetch = vi.fn(async () => Response.json({
    version: '2027-04-01T09:00:00.000Z', sourceDate: '2026-10-01', contentHash: 'sha256:' + '1'.repeat(64),
    language: 'fr', licence: 'Wiktionary contributors', source: 'test',
    files: { oa: 120 }, split: [], counts: { noun: 1, adj: 0, verb: 0 },
  }))
  const lexicon = fetchLexicon({ baseUrl: '/', online, fetch, reportError: vi.fn() })
  const storage = { readLibrary: async () => ({ decks: [makeDeck({ targetLanguageCode })], cards: [], notes: [], reviews: [], links: new Map() }) }
  const store = {
    linkBatch: vi.fn(), writeLink: vi.fn(), recordRefresh: async () => ({ changed: 0, newlyMatched: 0 }),
    checks: async () => new Map(), savedLexemes: async () => [], saveCheck: vi.fn(), discardCheck: vi.fn(), saveLexeme: vi.fn(),
  }
  const lexicons = backgroundChecks(storage, store, lexicon)
  const router = createRouter({ history: createMemoryHistory(), routes: stubRoutes(SettingsTools) })
  await router.push('/data')
  const root = document.createElement('div')
  document.body.append(root)
  const app = createApp(SettingsTools).use(router).provide(servicesKey, shallowRef({ lexicons } as Services))
  app.mount(root)
  cleanup = () => { app.unmount(); root.remove() }
  await lexicons.check()
  await nextTick()
  return { root, lexicons, fetch, online }
}

it('keeps focus on Check now and ignores repeat presses during an offline retry', async () => {
  const { root, lexicons, fetch, online } = await mount('fr')
  const row = root.querySelector('section ul > li')!
  expect(row.querySelector('h3')?.textContent).toBe('French')
  expect(row.textContent).toContain('Could not check for updates.')
  expect(root.querySelector('section ul button')).toBeNull()
  expect(fetch).not.toHaveBeenCalled()
  online.mockReturnValue(true)
  const button = root.querySelector<HTMLButtonElement>('section button')!
  button.focus()
  button.click()
  button.click()
  await vi.waitFor(() => expect(lexicons.busy).toBe(false))
  expect(fetch).toHaveBeenCalledOnce()
  expect(root.textContent).toContain('2027-04-01T09:00:00.000Z')
  expect(root.textContent).toContain('Source date 2026-10-01')
  expect(root.textContent).toContain('Wiktionary contributors')
  expect(document.activeElement).toBe(button)
})

it('does not show or fetch a lexicon for a Spanish deck', async () => {
  const { root, lexicons, fetch, online } = await mount('es')
  online.mockReturnValue(true)
  await lexicons.check()
  expect(root.textContent).not.toContain('Lexicons')
  expect(fetch).not.toHaveBeenCalled()
})
