// @vitest-environment jsdom
import { makeCaptureInput } from './fixtures'
import { afterEach, expect, it, vi } from 'vitest'
import { createApp, nextTick } from 'vue'
import { createMemoryHistory, createRouter } from 'vue-router'
import App from '../src/App.vue'
import { createServices } from '../src/app/providers'
import type { Services } from '../src/app/providers'
import { routes } from '../src/app/router'
import { createFsrsScheduler } from '../src/infra/scheduler/fsrs'
import { createMemoryStorage } from '../src/infra/storage/memory'
import { addNote } from '../src/modules/capture'

vi.mock('../src/app/providers', async (original) => ({
  ...await original<typeof import('../src/app/providers')>(),
  createServices: vi.fn(),
}))

let cleanup = () => {}
afterEach(() => { cleanup(); vi.resetAllMocks() })
const flush = async () => { for (let i = 0; i < 6; i++) { await Promise.resolve(); await nextTick() } }

async function mount(notes: number, suspended = false) {
  const scheduler = createFsrsScheduler()
  const storage = createMemoryStorage(scheduler)
  let id = 0
  let tick = 0
  const services = { scheduler, storage, clock: { now: () => new Date(Date.UTC(2026, 0, 1, 12) + ++tick * 1000).toISOString() }, ids: { generate: () => `id-${String(++id).padStart(4, '0')}` } }
  for (let i = 0; i < notes; i++) await addNote(makeCaptureInput({ targetText: `mot ${i}`, meaning: `word ${i}` }), services)
  if (suspended) {
    const [card] = await storage.readCards()
    await storage.writeSettings({ [`cardVisibility:${card!.id}`]: 'suspended' })
  }
  vi.mocked(createServices).mockResolvedValueOnce(services as unknown as Services)
  const router = createRouter({ history: createMemoryHistory(), routes })
  await router.push('/')
  await router.isReady()
  const element = document.createElement('div')
  document.body.append(element)
  const app = createApp(App).use(router)
  app.mount(element)
  await vi.waitFor(() => expect(element.querySelector<HTMLAnchorElement>('a[href="/study/objective"]')).not.toBeNull())
  element.querySelector<HTMLAnchorElement>('a[href="/study/objective"]')!.click()
  cleanup = () => { app.unmount(); element.remove() }
  await flush()
  return { element, router }
}

const header = (element: HTMLElement) => element.querySelector('header')!
const title = (element: HTMLElement) => element.querySelector('h1')?.textContent?.trim()
const tabs = (element: HTMLElement) => element.querySelector('nav[aria-label="Main"]')
const button = (scope: Element, label: string) => [...scope.querySelectorAll('button')].find(item => item.textContent?.trim() === label)

it('shows session progress and End session in the header, then the summary with tabs (J2)', async () => {
  const { element } = await mount(2)
  await vi.waitFor(() => expect(button(element, 'Start session')?.disabled).toBe(false))
  expect(element.textContent).toContain('4 questions')
  button(element, 'Production')!.click()
  await nextTick()
  button(element, 'Start session')!.click()
  await vi.waitFor(() => expect(title(element)).toBe('Card 1 of 2'))
  await flush()
  expect(tabs(element)).toBeNull()
  expect(button(header(element), 'End session')?.querySelector('svg')).toBeTruthy()
  expect(element.textContent).not.toContain('Session started with')
  const actions = element.querySelector('footer.card-actions')!
  for (const name of ['Edit note', 'Bury for today', 'Suspend', 'Save filter']) {
    expect(button(actions, name)).toBeDefined()
  }
  expect(element.querySelector('main')!.textContent).not.toContain('End session')
  const counts = () => element.querySelector<HTMLElement>('section[aria-labelledby="due-heading"]')!
  expect(counts().style.display).toBe('none')
  const statsLink = () => element.querySelector<HTMLAnchorElement>('main a[href="/study/stats"]')!
  expect(statsLink()).toBeNull()

  button(element, 'Reveal answer')!.click()
  await flush()
  expect(element.querySelector('footer.card-actions')).toBe(actions)
  button(element, 'Good')!.click()
  await vi.waitFor(() => expect(title(element)).toBe('Card 2 of 2'))
  expect(element.querySelector('footer.card-actions')).toBe(actions)
  expect(document.activeElement?.textContent?.trim()).toBe('Reveal answer')
  expect(header(element).querySelector('[role="progressbar"]')?.getAttribute('aria-valuenow')).toBe('1')

  button(header(element), 'End session')!.click()
  await vi.waitFor(() => expect(title(element)).toBe('Session ended'))
  expect(tabs(element)?.querySelector('[aria-current="page"]')?.textContent?.trim()).toBe('Study')
  expect(button(header(element), 'End session')).toBeUndefined()
  expect(element.textContent).toContain('You reviewed 1 of 2 cards.')
  expect(statsLink()).toBeNull()

  button(element, 'Done')!.click()
  await vi.waitFor(() => expect(title(element)).toBe('Study'))
  expect(counts().style.display).toBe('')
  expect(counts().textContent).toContain('1 new card')

  expect(statsLink().closest<HTMLElement>('.rows')!.style.display).toBe('')
  statsLink().click()
  await vi.waitFor(() => expect(title(element)).toBe('Stats'))
  await vi.waitFor(() => expect(element.querySelector('.maturity')?.textContent).toContain('1 learning'))
})

it('returns to Study with no summary when a session ends before any grade (E4)', async () => {
  const { element } = await mount(1)
  await vi.waitFor(() => expect(button(element, 'Start session')?.disabled).toBe(false))
  button(element, 'Start session')!.click()
  await vi.waitFor(() => expect(title(element)).toBe('Card 1 of 2'))
  await flush()
  button(header(element), 'End session')!.click()
  await vi.waitFor(() => expect(title(element)).toBe('Study'))
  expect(tabs(element)).not.toBeNull()
  expect(element.querySelector('a[href="/study/decks"]')).not.toBeNull()
})

it('refreshes the summary and preview after Resume without resetting objectives (E14)', async () => {
  const { element, router } = await mount(1, true)
  const overview = () => element.querySelector('.overview')?.textContent
  await vi.waitFor(() => expect(overview()).toContain('1 question'))
  button(element, 'Production')!.click()
  await nextTick()
  expect(button(element, 'Start session')!.disabled).toBe(true)
  expect(overview()).toContain('All matching cards are buried for today or suspended.')
  await router.push('/')
  await router.push('/study/suspended')
  button(element, 'Resume')!.click()
  await vi.waitFor(() => expect(element.textContent).toContain('Card resumed.'))
  await router.push('/')
  await router.push('/study/objective')
  await vi.waitFor(() => expect(overview()).toContain('1 question'))
  expect(element.textContent).not.toContain('No eligible cards for these notes')
  expect(button(element, 'Production')!.getAttribute('aria-pressed')).toBe('false')
  const dialog = element.querySelector<HTMLDialogElement>('.practice dialog')!
  dialog.showModal = () => { dialog.open = true }
  dialog.close = () => { dialog.open = false }
  button(element, 'Preview questions')!.click()
  await flush()
  expect(dialog.querySelector('.prompt')?.textContent?.trim()).toBe('mot 0')
  button(dialog, 'Done')!.click()
  button(element, 'Start session')!.click()
  await vi.waitFor(() => expect(title(element)).toBe('Card 1 of 1'))
  expect(element.querySelector('.flashcard')?.textContent).toContain('mot 0')
})

it('opens Study lists by address with a Back link and shows the deck question count', async () => {
  const { element, router } = await mount(1)
  for (const [path, heading] of [['filters', 'Saved filters'], ['suspended', 'Suspended cards'], ['objective', 'New learning objective'], ['decks', 'Select a deck']]) {
    await router.push('/study/' + path)
    await vi.waitFor(() => expect(title(element)).toBe(heading))
    expect(header(element).querySelector('a[aria-label="Back to Study"]')?.getAttribute('href')).toBe('/')
    expect(element.querySelector('#session-size')).toBeNull()
  }
  await vi.waitFor(() => expect(element.querySelector('.list-row-start')?.textContent).toContain('2 questions'))
  expect(element.querySelector<HTMLButtonElement>('.list-row-start')?.disabled).toBe(false)
})

it('dismisses the deck picker without applying a draft when leaving the objective', async () => {
  const { element, router } = await mount(1)
  await vi.waitFor(() => expect(element.querySelector('.practice .pick')).not.toBeNull())
  const dialog = element.querySelector<HTMLDialogElement>('.practice dialog')!
  dialog.showModal = () => { dialog.open = true }
  dialog.close = () => { dialog.open = false }
  const decks = element.querySelector<HTMLButtonElement>('.practice .pick')!
  decks.click()
  await flush()
  dialog.querySelector<HTMLInputElement>('input[type=checkbox]')!.click()
  expect(dialog.open).toBe(true)
  await router.push('/')
  expect(dialog.open).toBe(false)
  await router.push('/study/objective')
  expect(element.querySelector('.practice .pick')?.textContent).toContain('All')
})

it('discards a repeated session when returning to Suspended cards', async () => {
  const { element, router } = await mount(1)
  await vi.waitFor(() => expect(button(element, 'Start session')?.disabled).toBe(false))
  button(element, 'Start session')!.click()
  await vi.waitFor(() => expect(title(element)).toBe('Card 1 of 2'))
  button(header(element), 'End session')!.click()
  await vi.waitFor(() => expect(title(element)).toBe('Study'))
  await router.push('/study/suspended')
  header(element).querySelector<HTMLAnchorElement>('a[aria-label="Back to Study"]')!.click()
  await vi.waitFor(() => expect(title(element)).toBe('Study'))
  const repeat = () => element.querySelector<HTMLButtonElement>('.repeat-selection')
  await vi.waitFor(() => expect(repeat()?.disabled).toBe(false))
  repeat()!.click()
  await vi.waitFor(() => expect(title(element)).toBe('Card 1 of 2'))
  router.back()
  await vi.waitFor(() => expect(title(element)).toBe('Suspended cards'))
  expect(element.querySelector<HTMLElement>('.card-counts')?.style.display).toBe('')
  expect(element.querySelector('.flashcard')).toBeNull()
})

it('starts on the prompt after leaving an unchanged session edit', async () => {
  const { element, router } = await mount(1)
  await vi.waitFor(() => expect(button(element, 'Start session')?.disabled).toBe(false))
  button(element, 'Start session')!.click()
  await vi.waitFor(() => expect(button(element, 'Edit note')).toBeDefined())
  button(element, 'Edit note')!.click()
  await vi.waitFor(() => expect(button(header(element), 'Save')).toBeDefined())
  await router.push('/')
  await vi.waitFor(() => expect(title(element)).toBe('Study'))
  const repeat = () => element.querySelector<HTMLButtonElement>('.repeat-selection')
  await vi.waitFor(() => expect(repeat()?.disabled).toBe(false))
  repeat()!.click()
  await vi.waitFor(() => expect(title(element)).toBe('Card 1 of 2'))
  expect(button(element, 'Reveal answer')).toBeDefined()
})
