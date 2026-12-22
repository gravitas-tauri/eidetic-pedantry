// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createApp, defineComponent, h, inject, nextTick } from 'vue'
import { createMemoryHistory, createRouter } from 'vue-router'
import { defaultPreferences } from '../src/core/preferences'
import App from '../src/App.vue'
import { createServices, servicesKey } from '../src/app/providers'
import type { Services } from '../src/app/providers'
import { stubRoutes } from './app-routes'

vi.mock('../src/app/providers', async (importOriginal) => ({
  ...await importOriginal<typeof import('../src/app/providers')>(),
  createServices: vi.fn(),
}))

let cleanup: (() => void) | undefined
afterEach(() => {
  cleanup?.()
  cleanup = undefined
  vi.resetAllMocks()
})

async function mountShell(startup: Promise<Services>) {
  vi.mocked(createServices).mockReturnValue(startup)
  let injected: Services | null | undefined
  const page = defineComponent({
    setup() {
      injected = inject(servicesKey)?.value
      return () => h('div', { 'data-route': '' }, 'Routed content')
    },
  })
  const router = createRouter({
    history: createMemoryHistory(),
    routes: stubRoutes(page),
  })
  await router.push('/')
  await router.isReady()
  const container = document.createElement('div')
  document.body.append(container)
  const app = createApp(App).use(router)
  app.mount(container)
  cleanup = () => { app.unmount(); container.remove() }
  return { container, injected: () => injected }
}

describe('app shell startup', () => {
  it('waits for services before rendering the route and provides them to it', async () => {
    let resolve!: (services: Services) => void
    const startup = new Promise<Services>((done) => { resolve = done })
    const shell = await mountShell(startup)
    expect(createServices).toHaveBeenCalledOnce()
    expect(shell.container.querySelector('[role="status"]')?.textContent).toContain('Opening local storage')
    expect(shell.container.querySelector('[data-route]')).toBeNull()
    expect(shell.injected()).toBeUndefined()

    const services = { storage: { readSettings: async () => ({ preferences: { ...defaultPreferences(), theme: 'dark' } }) } } as unknown as Services
    resolve(services)
    await startup
    await nextTick()
    expect(shell.container.querySelector('[role="status"]')).toBeNull()
    expect(shell.container.querySelector('[role="alert"]')).toBeNull()
    expect(shell.container.querySelector('[data-route]')?.textContent).toBe('Routed content')
    expect(shell.injected()).toBe(services)
    expect(document.documentElement.dataset.theme).toBe('dark')
  })

  it('shows an error and never renders the route when startup fails', async () => {
    let reject!: (reason: Error) => void
    const startup = new Promise<Services>((_resolve, fail) => { reject = fail })
    const shell = await mountShell(startup)
    expect(shell.container.querySelector('[role="status"]')?.textContent).toContain('Opening local storage')
    expect(shell.container.querySelector('[data-route]')).toBeNull()

    reject(new Error('storage unavailable'))
    await startup.catch(() => {})
    await nextTick()
    expect(shell.container.querySelector('[role="alert"]')?.textContent).toContain('Local storage could not be opened')
    expect(shell.container.querySelector('[role="status"]')).toBeNull()
    expect(shell.container.querySelector('[data-route]')).toBeNull()
    expect(shell.injected()).toBeUndefined()
  })
})