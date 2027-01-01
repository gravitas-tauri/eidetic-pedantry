// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createApp, defineComponent, h, inject, nextTick, onMounted } from 'vue'
import { createMemoryHistory, createRouter } from 'vue-router'
import App from '../src/App.vue'
import { createServices } from '../src/app/providers'
import type { Services } from '../src/app/providers'
import { pageHeaderKey } from '../src/shared/ui/pageHeader'
import type { PageHeader } from '../src/shared/ui/pageHeader'
import { stubRoutes } from './app-routes'

vi.mock('../src/app/providers', async (original) => ({
  ...await original<typeof import('../src/app/providers')>(),
  createServices: vi.fn(),
}))
vi.mock('../src/shared/reportError', () => ({ reportError: vi.fn() }))

let cleanup = () => {}
afterEach(() => { cleanup(); vi.resetAllMocks() })
const flush = async () => { for (let i = 0; i < 6; i++) { await Promise.resolve(); await nextTick() } }

const page = defineComponent(() => () => h('p', 'Page content'))

async function mount(path: string, startup: Promise<Services> = Promise.resolve({ storage: { readSettings: async () => ({}) } } as unknown as Services), component = page) {
  vi.mocked(createServices).mockReturnValueOnce(startup)
  const router = createRouter({ history: createMemoryHistory(), routes: stubRoutes(component) })
  await router.push(path)
  await router.isReady()
  const element = document.createElement('div')
  document.body.append(element)
  const app = createApp(App).use(router)
  app.mount(element)
  cleanup = () => { app.unmount(); element.remove() }
  await flush()
  return { element, router }
}

const title = (element: HTMLElement) => element.querySelector('h1')?.textContent?.trim()
const tabs = (element: HTMLElement) => element.querySelector('nav[aria-label="Main"]')
const currentTab = (element: HTMLElement) => tabs(element)?.querySelector('[aria-current="page"]')?.textContent?.trim()
const back = (element: HTMLElement) => element.querySelector<HTMLAnchorElement>('a.header-back')

describe('page frame', () => {
  it('shows each area page with the icon, its title and its tab marked (J1, scenario 1)', async () => {
    const { element, router } = await mount('/')
    expect(title(element)).toBe('Study')
    expect(currentTab(element)).toBe('Study')
    expect(element.querySelector('.header-icon')).not.toBeNull()
    expect(back(element)).toBeNull()
    expect([...tabs(element)!.querySelectorAll('a')].map(link => link.textContent?.trim())).toEqual(['Study', 'Library', 'Settings'])

    await router.push('/library')
    await flush()
    expect(title(element)).toBe('Library')
    expect(currentTab(element)).toBe('Library')
    await router.push('/data/import')
    await flush()
    expect(currentTab(element)).toBe('Library')
    expect(back(element)?.getAttribute('href')).toBe('/library')

    await router.push('/data')
    await flush()
    expect(title(element)).toBe('Settings')
    expect(currentTab(element)).toBe('Settings')
  })

  it('gives sub-pages a back button to their area and keeps the area tab marked (J1.5)', async () => {
    const { element, router } = await mount('/library/link-words')
    expect(title(element)).toBe('Review grammar')
    expect(currentTab(element)).toBe('Library')
    expect(back(element)?.getAttribute('aria-label')).toBe('Back to Library')
    expect(element.querySelector('.header-icon')).toBeNull()
    back(element)!.click()
    await vi.waitFor(() => expect(router.currentRoute.value.name).toBe('library'))
  })

  it.each(['/library/add', '/library/notes/n/edit'])('leaves the tabs out of the note form at %s and keeps a way back until the form loads', async (path) => {
    const { element } = await mount(path)
    expect(tabs(element)).toBeNull()
    expect(back(element)?.getAttribute('aria-label')).toBe('Back to Library')
  })

  it('keeps Settings current under a bookmarked dialog (E7, scenario 13)', async () => {
    const { element } = await mount('/data/restore')
    expect(title(element)).toBe('Settings')
    expect(currentTab(element)).toBe('Settings')
    expect(back(element)).toBeNull()
  })

  it('opens Stats as a sub-page of Study', async () => {
    const { element, router } = await mount('/')
    await router.push('/study/stats')
    await flush()
    expect(title(element)).toBe('Stats')
    expect(document.activeElement).toBe(element.querySelector('h1'))
    expect(currentTab(element)).toBe('Study')
    expect(back(element)?.getAttribute('aria-label')).toBe('Back to Study')
    expect(back(element)?.getAttribute('href')).toBe('/')
  })

  it('moves focus to the page title after navigating (scenario 3)', async () => {
    const { element, router } = await mount('/')
    await router.push('/data/settings')
    expect(router.currentRoute.value.path).toBe('/data')
    await flush()
    expect(document.activeElement).toBe(element.querySelector('h1'))
    expect(title(element)).toBe('Settings')
  })

  it('redirects addresses from before the app had areas', async () => {
    const { router } = await mount('/notes/n/edit')
    expect(router.currentRoute.value.fullPath).toBe('/library/notes/n/edit')
    await router.push('/library/m/edit?fromDeck=travel')
    expect(router.currentRoute.value.fullPath).toBe('/library/notes/m/edit?fromDeck=travel')
    for (const [old, name] of [['/notes', 'library'], ['/notes/import', 'note-import'], ['/backup', 'backup'], ['/restore', 'restore'], ['/purge', 'purge']]) {
      await router.push(old!)
      expect(router.currentRoute.value.name).toBe(name)
    }
  })

  it('never shows the app name, a section label or a second page title (scenario 14)', async () => {
    const { element, router } = await mount('/library')
    expect(element.textContent).not.toContain('Eidetic Pedantry')
    expect(element.querySelectorAll('h1')).toHaveLength(1)
    expect(document.title).toBe('Library · Eidetic Pedantry')
    await router.push('/data/backup')
    await flush()
    expect(document.title).toBe('Settings · Eidetic Pedantry')
  })

  it('explains how to reopen after a blocked upgrade without suggesting data removal', async () => {
    const { element } = await mount('/', Promise.reject(new DOMException('blocked', 'UpgradeBlockedError')))
    expect(element.querySelector('[role="alert"]')?.textContent).toContain('Close other windows of this app, then reload')
    expect(element.querySelector('[role="alert"] button')).toBeNull()
    expect(tabs(element)).toBeNull()
  })

  it('shows the storage error without tabs and offers purge (E3, scenario 9)', async () => {
    const { element } = await mount('/', Promise.reject(new Error('unavailable')))
    expect(title(element)).toBe('Storage unavailable')
    expect(tabs(element)).toBeNull()
    expect(element.querySelector('[role="alert"] button')?.textContent?.trim()).toBe('Purge local data')
  })

  it('replaces the tabs with progress during a session and restores them for the summary (J2, scenario 4)', async () => {
    let header!: PageHeader
    const sessionPage = defineComponent(() => {
      const state = inject(pageHeaderKey)!
      onMounted(() => { state.session = { position: 2, total: 5 } })
      header = state
      return () => h('p', 'Session')
    })
    const { element } = await mount('/', undefined, sessionPage)
    expect(title(element)).toBe('Card 2 of 5')
    expect(tabs(element)).toBeNull()
    expect(element.querySelector('[role="progressbar"]')?.getAttribute('aria-valuenow')).toBe('1')
    expect(element.querySelector('[role="progressbar"]')?.getAttribute('aria-valuemax')).toBe('5')

    Object.assign(header, { session: null, title: 'Session complete' })
    await flush()
    expect(title(element)).toBe('Session complete')
    expect(currentTab(element)).toBe('Study')
    expect(element.querySelector('[role="progressbar"]')).toBeNull()
  })
})
