// @vitest-environment jsdom
import { defaultPractice } from '../src/core/selection/practice'
import { expectationOf } from '../src/core/restore'
import { checkBackup } from '../src/modules/restore'
import { loggedFilters } from '../src/infra/storage/sessionFilters'
import { readJsonBackup, writeJsonBackup } from '../src/infra/importExport/json'
import 'fake-indexeddb/auto'
import { IDBFactory } from 'fake-indexeddb'
import { makeCaptureInput, makeDeckEvent, makeLexeme, makeNote, makeNoteEvents } from './fixtures'
import { afterEach, expect, it, vi } from 'vitest'
import { createApp, nextTick, shallowRef } from 'vue'
import StartSession from '../src/app/StartSession.vue'
import { createServices, servicesKey, type Services } from '../src/app/providers'
import { createFsrsScheduler } from '../src/infra/scheduler/fsrs'
import { createMemoryStorage } from '../src/infra/storage/memory'
import { addNote } from '../src/modules/capture'
import { gradeCard } from '../src/modules/study'

let cleanup: (() => void) | undefined
afterEach(() => { localStorage.clear(); cleanup?.(); cleanup = undefined; vi.restoreAllMocks(); vi.unstubAllGlobals() })

function setup(invalidSettings = false, configure?: (storage: ReturnType<typeof createMemoryStorage>) => void) {
  const scheduler = createFsrsScheduler()
  const storage = createMemoryStorage(scheduler)
  if (invalidSettings) void storage.writeSettings({ studySession: { size: 0, minimumNew: 0 } })
  configure?.(storage)
  let id = 0
  const services = { scheduler, storage, clock: { now: () => '2026-01-01T12:00:00.000Z' }, ids: { generate: () => `id-${String(++id).padStart(4, '0')}` } }
  return { services, storage, ...mountSession(services) }
}

async function repeatLast(container: HTMLElement) {
  const repeat = () => container.querySelector<HTMLButtonElement>('.routes .button-primary')
  await vi.waitFor(() => expect(repeat()?.disabled).toBe(false))
  repeat()!.click()
}

function mountSession(services: Services) {
  const container = document.createElement('div')
  document.body.append(container)
  const app = createApp(StartSession)
  app.provide(servicesKey, shallowRef(services))
  app.mount(container)
  ;[...container.querySelectorAll('button')].find(item => item.textContent?.trim() === 'New learning objective')!.click()
  cleanup = () => { app.unmount(); container.remove(); services.closeStorage?.() }
  return { container, app }
}

it('announces recovered invalid defaults and allows studying', async () => {
  const { storage, container } = setup(true)
  await vi.waitFor(() => expect(container.querySelector('[role="alert"]')?.textContent).toContain('invalid and have been reset'))
  expect((container.querySelector('#session-size') as HTMLInputElement).value).toBe('10')
  expect((container.querySelector('#minimum-new') as HTMLInputElement).value).toBe('5')
  expect([...container.querySelectorAll('button')].find(button => button.textContent?.trim() === 'Start session')?.disabled).toBe(false)
  expect((await storage.readSettings()).studySession).toEqual({ size: 10, minimumNew: 5 })
})

it('offers retry on a settings read failure without resetting anything', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => {})
  const { storage, container } = setup(false, store => {
    vi.spyOn(store, 'readSettings').mockRejectedValueOnce(new Error('read failed'))
  })
  await vi.waitFor(() => expect(container.textContent).toContain('Could not load session settings'))
  expect(container.textContent).not.toContain('have been reset')
  expect(await storage.readSettings()).toEqual({})
  ;[...container.querySelectorAll('button')].find(button => button.textContent?.trim() === 'Try again')!.click()
  await vi.waitFor(() => expect(container.querySelector('#session-size')).not.toBeNull())
  expect(document.activeElement?.textContent?.trim()).toBe('Start session')
})

it('offers retry if recovery fails without claiming it succeeded', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => {})
  const { storage, container } = setup(true, store => {
    vi.spyOn(store, 'recoverStudySessionSettings').mockRejectedValueOnce(new Error('write failed'))
  })
  await vi.waitFor(() => expect(container.textContent).toContain('Could not load session settings'))
  expect(container.textContent).not.toContain('have been reset')
  expect((await storage.readSettings()).studySession).toEqual({ size: 0, minimumNew: 0 })
  ;[...container.querySelectorAll('button')].find(button => button.textContent?.trim() === 'Try again')!.click()
  await vi.waitFor(() => expect(container.textContent).toContain('invalid and have been reset'))
})

it('focuses Reveal answer when a nonempty session starts', async () => {
  const { services, container } = setup()
  await addNote(makeCaptureInput(), services)
  const start = container.querySelector<HTMLButtonElement>('.actions .button-primary')!
  await vi.waitFor(() => expect(start.disabled).toBe(false))
  start.focus()
  start.click()
  await vi.waitFor(() => {
    const reveal = [...container.querySelectorAll('button')].find(button => button.textContent?.trim() === 'Reveal answer')
    expect(reveal).toBeDefined()
    expect(document.activeElement).toBe(reveal)
  })
})

it('reveals from the card without grading on a repeated card tap', async () => {
  const { services, storage, container } = setup()
  await addNote(makeCaptureInput(), services)
  const start = container.querySelector<HTMLButtonElement>('.actions .button-primary')!
  await vi.waitFor(() => expect(start.disabled).toBe(false))
  start.click()
  await vi.waitFor(() => expect(container.querySelector('.flashcard button')).not.toBeNull())
  const card = container.querySelector<HTMLElement>('.flashcard')!
  vi.spyOn(card, 'getBoundingClientRect').mockReturnValue({ height: 600 } as DOMRect)
  const before = await storage.readEvents()
  card.querySelector<HTMLButtonElement>('button')!.click()
  await nextTick()
  expect(document.activeElement).toBe(card.querySelector('.answer'))
  expect(card.style.minHeight).toBe('600px')
  card.click()
  await nextTick()
  expect(await storage.readEvents()).toEqual(before)
  expect(container.querySelector('[data-grade="good"]')).not.toBeNull()
})

it.each(['recognition', 'production'] as const)('shows the correct %s question and focuses its answer', async type => {
  const { storage, container } = setup()
  await storage.appendEvents([
    makeDeckEvent({ targetLanguageCode: 'de', baseLanguageCode: 'fr' }),
    ...makeNoteEvents({ note: { targetText: 'der Lehrer', meaning: 'le professeur' }, card: { type } }),
  ])
  const { click, see } = sessionControls(container)
  await see('What to practise')
  click(type === 'recognition' ? 'Production' : 'Recognition')
  await nextTick()
  click('Start session')
  await see('Reveal answer')
  const card = container.querySelector('.flashcard')!
  expect(card.querySelector('.face-label')?.textContent?.trim()).toBe(type === 'recognition' ? 'Wiedererkennen' : 'Produktion')
  expect(card.querySelector('.prompt')?.textContent?.trim()).toBe(type === 'recognition' ? 'der Lehrer' : 'le professeur')
  expect(card.querySelector('.answer')).toBeNull()
  const before = await storage.readEvents()
  click('Reveal answer')
  await vi.waitFor(() => expect(document.activeElement).toBe(card.querySelector('.answer')))
  const items = [...card.querySelectorAll<HTMLParagraphElement>('.face > p')]
  expect(items.map(item => [item.textContent?.trim(), item.lang])).toEqual(type === 'recognition'
    ? [['le professeur', 'fr'], ['der Lehrer', 'de']]
    : [['der Lehrer', 'de'], ['le professeur', 'fr']])
  expect(await storage.readEvents()).toEqual(before)
})

it('starts with loaded languages despite saved global filters', async () => {
  const { services, storage, container } = setup()
  await addNote(makeCaptureInput(), services)
  const preferences = { activeLanguages: ['de'], enabledCardTypes: ['recognition'], theme: 'light', strictness: 'strict' }
  await storage.writeSettings({ preferences })
  const start = container.querySelector<HTMLButtonElement>('.actions .button-primary')!
  await vi.waitFor(() => expect(start.disabled).toBe(false))
  start.focus()
  start.click()
  await vi.waitFor(() => expect(container.textContent).toContain('Reveal answer'))
  expect(await storage.readSettings()).toMatchObject({ preferences })
})

it('prepares a session from saved cards, showing pending and empty states', async () => {
  const { services, storage, container } = setup()
  await nextTick()
  const button = container.querySelector<HTMLButtonElement>('.actions .button-primary')!
  let release!: () => void
  const read = storage.readEvents.bind(storage)
  vi.spyOn(storage, 'readEvents').mockImplementationOnce(async () => {
    await new Promise<void>(resolve => { release = resolve })
    return read()
  })
  await vi.waitFor(() => expect(button.disabled).toBe(false))
  button.click()
  await nextTick()
  expect(button.disabled).toBe(true)
  expect(container.textContent).toContain('Preparing your session')
  await vi.waitFor(() => expect(release).toBeDefined())
  release()
  await vi.waitFor(() => expect(container.textContent).toContain('Add a note to start studying'))
  await addNote(makeCaptureInput(), services)
  sessionControls(container).click('Production')
  await nextTick()
  button.click()
  await vi.waitFor(() => expect(container.textContent).toContain('Card 1 of 1'))
  expect(container.textContent).toContain('bonjour')
  expect(container.textContent).not.toContain('hello')
  expect([...container.querySelectorAll('button')].some(item => item.textContent?.trim() === 'Good')).toBe(false)
  ;[...container.querySelectorAll('button')].find(item => item.textContent?.trim() === 'Reveal answer')!.click()
  await nextTick()
  expect(container.textContent).toContain('hello')
  ;[...container.querySelectorAll('button')].find(item => item.textContent?.trim() === 'Good')!.click()
  await vi.waitFor(() => expect(container.textContent).toContain('Session complete'))
  const events = await storage.readEvents()
  expect(events.filter(event => event.type === 'cardReviewed')).toHaveLength(1)
})

it('keeps the answer visible and allows retry when a grade cannot be saved', async () => {
  const { services, storage, container } = setup()
  await addNote(makeCaptureInput(), services)
  await vi.waitFor(() => expect(container.querySelector<HTMLButtonElement>('.actions .button-primary')?.disabled).toBe(false))
  sessionControls(container).click('Production')
  await nextTick()
  container.querySelector<HTMLButtonElement>('.actions .button-primary')!.click()
  await vi.waitFor(() => expect(container.textContent).toContain('bonjour'))
  ;[...container.querySelectorAll('button')].find(item => item.textContent?.trim() === 'Reveal answer')!.click()
  await nextTick()
  vi.spyOn(console, 'error').mockImplementation(() => {})
  vi.spyOn(storage, 'appendEvent').mockRejectedValueOnce(new Error('disk full'))
  ;[...container.querySelectorAll('button')].find(item => item.textContent?.trim() === 'Again')!.click()
  await vi.waitFor(() => expect(container.querySelector('[role="alert"]')?.textContent).toContain('Could not save'))
  expect(container.textContent).toContain('hello')
  ;[...container.querySelectorAll('button')].find(item => item.textContent?.trim() === 'Again')!.click()
  await vi.waitFor(() => expect(container.textContent).toContain('Session complete'))
  expect(container.textContent).toContain('You reviewed 1 of 1 cards.')
  expect(container.textContent).toContain('Again 1 · Hard 0 · Good 0 · Easy 0')
})

it('reports failures and permits retry', async () => {
  const { storage, container } = setup()
  const failure = new Error('disk error')
  vi.spyOn(console, 'error').mockImplementation(() => {})
  vi.spyOn(storage, 'readEvents').mockRejectedValueOnce(failure)
  await nextTick()
  const button = container.querySelector<HTMLButtonElement>('.actions .button-primary')!
  await vi.waitFor(() => expect(button.disabled).toBe(false))
  button.click()
  await vi.waitFor(() => expect(container.querySelector('[role="alert"]')?.textContent).toContain('Could not start'))
  expect(console.error).toHaveBeenCalledWith('[Start session]', failure)
  button.click()
  await vi.waitFor(() => expect(container.textContent).toContain('Add a note to start studying'))
})

it('validates and saves the session settings as a pair', async () => {
  const { services, storage, container } = setup()
  await addNote(makeCaptureInput(), services)
  await vi.waitFor(() => expect(container.querySelector('#session-size')).not.toBeNull())
  const size = container.querySelector('#session-size') as HTMLInputElement
  const minimum = container.querySelector('#minimum-new') as HTMLInputElement
  size.value = '2'; size.dispatchEvent(new Event('input'))
  minimum.value = '3'; minimum.dispatchEvent(new Event('input'))
  await vi.waitFor(() => expect(container.querySelector<HTMLButtonElement>('.actions .button-primary')?.disabled).toBe(false))
  container.querySelector<HTMLButtonElement>('.actions .button-primary')!.click()
  await nextTick()
  expect(container.textContent).toContain('Minimum new cards must')
  expect(await storage.readSettings()).toEqual({})
  minimum.value = '1'; minimum.dispatchEvent(new Event('input'))
  await vi.waitFor(() => expect(container.querySelector<HTMLButtonElement>('.actions .button-primary')?.disabled).toBe(false))
  container.querySelector<HTMLButtonElement>('.actions .button-primary')!.click()
  await vi.waitFor(() => expect(container.textContent).toContain('Reveal answer'))
  expect((await storage.readSettings()).studySession).toEqual({ size: 2, minimumNew: 1 })
})

it('saves defaults without starting a session and reports storage failure', async () => {
  const { storage, container } = setup()
  await vi.waitFor(() => expect(container.querySelector('#session-size')).not.toBeNull())
  const save = [...container.querySelectorAll('button')].find(button => button.textContent?.trim() === 'Save session defaults')!
  expect(save.disabled).toBe(true)
  expect(save.getAttribute('aria-label')).toBe('Save session defaults')
  const size = container.querySelector<HTMLInputElement>('#session-size')!
  size.value = '11'; size.dispatchEvent(new Event('input'))
  await nextTick()
  expect(save.disabled).toBe(false)
  size.value = '10'; size.dispatchEvent(new Event('input'))
  await nextTick()
  expect(save.disabled).toBe(true)
  size.value = '11'; size.dispatchEvent(new Event('input'))
  await nextTick()
  const failure = new Error('disk full')
  const report = vi.spyOn(console, 'error').mockImplementation(() => {})
  vi.spyOn(storage, 'updateSetting').mockRejectedValueOnce(failure)
  save.click()
  await vi.waitFor(() => expect(container.textContent).toContain('Could not save session defaults'))
  expect(report).toHaveBeenCalledWith('[Save session settings]', failure)
  expect(await storage.readSettings()).toEqual({})
  save.focus()
  save.click()
  await vi.waitFor(() => expect(container.textContent).toContain('Session defaults saved.'))
  expect((await storage.readSettings()).studySession).toEqual({ size: 11, minimumNew: 5 })
  expect(save.disabled).toBe(true)
  expect(document.activeElement).toBe(size)
})

it('explains when all reviewed cards are due in the future', async () => {
  const { services, container } = setup()
  await addNote(makeCaptureInput(), services)
  await vi.waitFor(() => expect(container.querySelector('#session-size')).not.toBeNull())
  await vi.waitFor(() => expect(container.querySelector<HTMLButtonElement>('.actions .button-primary')?.disabled).toBe(false))
  sessionControls(container).click('Production')
  await nextTick()
  container.querySelector<HTMLButtonElement>('.actions .button-primary')!.click()
  await vi.waitFor(() => expect(container.textContent).toContain('Reveal answer'))
  ;[...container.querySelectorAll('button')].find(button => button.textContent?.trim() === 'Reveal answer')!.click()
  await nextTick()
  ;[...container.querySelectorAll('button')].find(button => button.textContent?.trim() === 'Easy')!.click()
  await vi.waitFor(() => expect(container.textContent).toContain('Session complete'))
  ;[...container.querySelectorAll('button')].find(button => button.textContent?.trim() === 'Done')!.click()
  await nextTick()

  await repeatLast(container)
  await vi.waitFor(() => expect(container.textContent).toContain('No cards are due. Next card due:'))
})

it('ends an ungraded revealed session without saving', async () => {
  const { services, storage, container } = setup()
  await addNote(makeCaptureInput(), services)
  await vi.waitFor(() => expect(container.querySelector<HTMLButtonElement>('.actions .button-primary')?.disabled).toBe(false))
  sessionControls(container).click('Production')
  await nextTick()
  container.querySelector<HTMLButtonElement>('.actions .button-primary')!.click()
  await vi.waitFor(() => expect(container.textContent).toContain('bonjour'))
  expect(container.textContent).not.toContain('Start a new session')
  ;[...container.querySelectorAll('button')].find(item => item.textContent?.trim() === 'Reveal answer')!.click()
  await nextTick()
  ;[...container.querySelectorAll('button')].find(item => item.textContent?.trim() === 'End session')!.click()
  await nextTick()
  expect(container.textContent).toContain('Repeat last selection')
  expect(container.textContent).not.toContain('Session ended')
  expect((await storage.readEvents()).filter(event => event.type === 'cardReviewed')).toHaveLength(0)
})

it('disables ending during a save and allows ending after a failure', async () => {
  const { services, storage, container } = setup()
  await addNote(makeCaptureInput(), services)
  await vi.waitFor(() => expect(container.querySelector<HTMLButtonElement>('.actions .button-primary')?.disabled).toBe(false))
  sessionControls(container).click('Production')
  await nextTick()
  container.querySelector<HTMLButtonElement>('.actions .button-primary')!.click()
  await vi.waitFor(() => expect(container.textContent).toContain('bonjour'))
  ;[...container.querySelectorAll('button')].find(item => item.textContent?.trim() === 'Reveal answer')!.click()
  await nextTick()
  vi.spyOn(console, 'error').mockImplementation(() => {})
  let reject!: (error: Error) => void
  vi.spyOn(storage, 'appendEvent').mockImplementationOnce(() => new Promise((_, fail) => { reject = fail }))
  ;[...container.querySelectorAll('button')].find(item => item.textContent?.trim() === 'Good')!.click()
  await vi.waitFor(() => expect(reject).toBeDefined())
  const end = [...container.querySelectorAll('button')].find(item => item.textContent?.trim() === 'End session')!
  expect(end.disabled).toBe(true)
  reject(new Error('disk full'))
  await vi.waitFor(() => expect(container.textContent).toContain('Could not save'))
  expect(end.disabled).toBe(false)
  expect(container.textContent).toContain('hello')
  end.click()
  await nextTick()
  expect(container.textContent).not.toContain('Session ended')
  expect((await storage.readEvents()).filter(event => event.type === 'cardReviewed')).toHaveLength(0)
})

it('ends early after a saved review without losing it', async () => {
  const { services, storage, container } = setup()
  for (const front of ['one', 'two']) {
    await addNote(makeCaptureInput({ targetText: front, meaning: 'answer' }), services)
  }
  vi.spyOn(services.clock, 'now').mockReturnValue('2026-01-01T12:01:00.000Z')
  await vi.waitFor(() => expect(container.querySelector<HTMLButtonElement>('.actions .button-primary')?.disabled).toBe(false))
  sessionControls(container).click('Production')
  await nextTick()
  container.querySelector<HTMLButtonElement>('.actions .button-primary')!.click()
  await vi.waitFor(() => expect(container.textContent).toContain('Card 1 of 2'))
  ;[...container.querySelectorAll('button')].find(item => item.textContent?.trim() === 'Reveal answer')!.click()
  await nextTick()
  ;[...container.querySelectorAll('button')].find(item => item.textContent?.trim() === 'Good')!.click()
  await vi.waitFor(() => expect(container.textContent).toContain('Card 2 of 2'))
  ;[...container.querySelectorAll('button')].find(item => item.textContent?.trim() === 'End session')!.click()
  await vi.waitFor(() => expect(container.textContent).toContain('Session ended'))
  expect(container.textContent).toContain('You reviewed 1 of 2 cards.')
  expect(container.textContent).toContain('Again 0 · Hard 0 · Good 1 · Easy 0')
  expect(container.textContent).toContain('1 card was not reviewed.')
  expect((await storage.readEvents()).filter(event => event.type === 'cardReviewed')).toHaveLength(1)
})

it('summarises every grade, announces completion and resets focus and counts', async () => {
  const { services, storage, container } = setup()
  for (const front of ['one', 'two', 'three', 'four']) {
    await addNote(makeCaptureInput({ targetText: front, meaning: 'answer' }), services)
  }
  vi.spyOn(services.clock, 'now').mockReturnValue('2026-01-01T12:01:00.000Z')
  const button = (label: string) => [...container.querySelectorAll('button')].find(item => item.textContent?.trim() === label)!
  await vi.waitFor(() => expect(button('Start session').disabled).toBe(false))
  sessionControls(container).click('Production')
  await nextTick()
  button('Start session').click()
  await vi.waitFor(() => expect(container.textContent).toContain('Card 1 of 4'))
  for (const [i, grade] of ['Again', 'Hard', 'Good', 'Easy'].entries()) {
    button('Reveal answer').click()
    await nextTick()
    button(grade).click()
    await vi.waitFor(() => expect(container.textContent).toContain(i === 3 ? 'Session complete' : `Card ${i + 2} of 4`))
  }
  const summary = container.querySelector('[role="status"]') as HTMLElement
  expect(summary.textContent).toContain('You reviewed 4 of 4 cards.')
  expect(summary.textContent).toContain('Again 1 · Hard 1 · Good 1 · Easy 1')
  expect(summary.textContent).not.toContain('not reviewed')
  expect(document.activeElement).toBe(summary)
  expect(container.textContent).not.toContain('Start session')
  button('Done').click()
  await nextTick()
  await vi.waitFor(() => expect(document.activeElement).toBe(container.querySelector('.routes button')))
  expect(container.textContent).not.toContain('Session complete')
  expect((await storage.readEvents()).filter(event => event.type === 'cardReviewed')).toHaveLength(4)
  await addNote(makeCaptureInput({ targetText: 'five', meaning: 'answer' }), services)
  vi.spyOn(services.clock, 'now').mockReturnValue('2026-01-01T12:02:00.000Z')

  await repeatLast(container)
  await vi.waitFor(() => expect(container.textContent).toContain('Card 1 of 2'))
  button('Reveal answer').click()
  await nextTick()
  button('Good').click()
  await vi.waitFor(() => expect(container.textContent).toContain('Card 2 of 2'))
  button('End session').click()
  await vi.waitFor(() => expect(container.textContent).toContain('Session ended'))
  expect(container.textContent).toContain('Again 0 · Hard 0 · Good 1 · Easy 0')
})

it('does not count a failed grade when ending after a saved review', async () => {
  const { services, storage, container } = setup()
  for (const front of ['one', 'two']) {
    await addNote(makeCaptureInput({ targetText: front, meaning: 'answer' }), services)
  }
  vi.spyOn(services.clock, 'now').mockReturnValue('2026-01-01T12:01:00.000Z')
  const button = (label: string) => [...container.querySelectorAll('button')].find(item => item.textContent?.trim() === label)!
  await vi.waitFor(() => expect(button('Start session').disabled).toBe(false))
  sessionControls(container).click('Production')
  await nextTick()
  button('Start session').click()
  await vi.waitFor(() => expect(container.textContent).toContain('Card 1 of 2'))
  button('Reveal answer').click()
  await nextTick()
  button('Hard').click()
  await vi.waitFor(() => expect(container.textContent).toContain('Card 2 of 2'))
  button('Reveal answer').click()
  await nextTick()
  vi.spyOn(console, 'error').mockImplementation(() => {})
  vi.spyOn(storage, 'appendEvent').mockRejectedValueOnce(new Error('disk full'))
  button('Again').click()
  await vi.waitFor(() => expect(container.textContent).toContain('Could not save'))
  button('End session').click()
  await vi.waitFor(() => expect(container.textContent).toContain('Session ended'))
  expect(container.textContent).toContain('Again 0 · Hard 1 · Good 0 · Easy 0')
  expect(document.activeElement).toBe(container.querySelector('[role="status"]'))
})

it('discards the summary on unmount while retaining saved reviews', async () => {
  const { services, storage, container, app } = setup()
  await addNote(makeCaptureInput(), services)
  await vi.waitFor(() => expect(container.querySelector<HTMLButtonElement>('.actions .button-primary')?.disabled).toBe(false))
  sessionControls(container).click('Production')
  await nextTick()
  container.querySelector<HTMLButtonElement>('.actions .button-primary')!.click()
  await vi.waitFor(() => expect(container.textContent).toContain('bonjour'))
  ;[...container.querySelectorAll('button')].find(item => item.textContent?.trim() === 'Reveal answer')!.click()
  await nextTick()
  ;[...container.querySelectorAll('button')].find(item => item.textContent?.trim() === 'Good')!.click()
  await vi.waitFor(() => expect(container.textContent).toContain('Session complete'))
  app.unmount()
  const remounted = createApp(StartSession)
  remounted.provide(servicesKey, shallowRef(services))
  remounted.mount(container)
  cleanup = () => { remounted.unmount(); container.remove() }
  expect(container.textContent).toContain('Repeat last selection')
  expect(container.textContent).not.toContain('Session complete')
  expect((await storage.readEvents()).filter(event => event.type === 'cardReviewed')).toHaveLength(1)
})
it.each([
  ['recognition', 'Wiedererkennen', 'der Lehrer', 'de', 'le professeur', 'fr'],
  ['production', 'Produktion', 'le professeur', 'fr', 'der Lehrer', 'de'],
] as const)('presents %s in the owning deck languages without writing a review', async (type, direction, prompt, from, answer, to) => {
  const { storage, container } = setup()
  const timestamp = '2025-01-01T00:00:00.000Z'
  await storage.appendEvents([
    makeDeckEvent({ id: 'words', targetLanguageCode: 'de', baseLanguageCode: 'fr' }, 'a', timestamp),
    ...makeNoteEvents({
      timestamp, noteEventId: 'b', cardEventId: 'c', card: { type },
      note: { deckId: 'words', targetText: 'der Lehrer', meaning: 'le professeur' },
    }),
  ])
  const button = (text: string) => [...container.querySelectorAll('button')].find(item => item.textContent?.trim() === text)!
  await vi.waitFor(() => expect(button('Start session').disabled).toBe(false))
  button(type === 'recognition' ? 'Production' : 'Recognition').click()
  await nextTick()
  button('Start session').click()
  await vi.waitFor(() => expect(container.textContent).toContain(direction))
  expect(container.querySelector('.prompt')?.textContent?.trim()).toBe(prompt)
  expect(container.querySelector('.prompt')?.getAttribute('lang')).toBe(from)
  expect(container.textContent).not.toContain(answer)
  button('Reveal answer').click()
  await nextTick()
  await nextTick()
  expect(document.activeElement).toBe(container.querySelector('.answer'))
  expect(document.activeElement?.textContent?.trim()).toBe(answer)
  expect(document.activeElement?.getAttribute('lang')).toBe(to)
  expect(await storage.readEvents()).toHaveLength(3)
})

it('resolves a new pair and direction for each card in a mixed session', async () => {
  const { storage, container } = setup()
  const timestamp = '2025-01-01T00:00:00.000Z'
  for (const [id, baseLanguageCode, meaning, type] of [
    ['1', 'fr', 'le professeur', 'recognition'],
    ['2', 'en', 'the teacher', 'production'],
  ] as const) {
    await storage.appendEvents([
      makeDeckEvent({ id, targetLanguageCode: 'de', baseLanguageCode }, id + 'a', timestamp),
      ...makeNoteEvents({
        timestamp, noteEventId: id + 'b', cardEventId: id + 'c',
        note: { id, deckId: id, targetText: 'der Lehrer', meaning }, card: { id, type },
      }),
    ])
  }
  vi.spyOn(Math, 'random').mockReturnValue(0.9)
  const button = (text: string) => [...container.querySelectorAll('button')].find(item => item.textContent?.trim() === text)!
  await vi.waitFor(() => expect(button('Start session').disabled).toBe(false))
  button('Start session').click()
  await vi.waitFor(() => expect(container.textContent).toContain('Wiedererkennen'))
  button('Reveal answer').click()
  await nextTick()
  expect(container.textContent).toContain('le professeur')
  button('Good').click()
  await vi.waitFor(() => expect(container.textContent).toContain('Produktion'))
  expect(container.textContent).toContain('the teacher')
  expect(container.textContent).not.toContain('der Lehrer')
  expect((await storage.readEvents()).filter(event => event.type === 'cardReviewed')).toHaveLength(1)
})

it('blocks grading and offers a way back when the deck is missing', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => {})
  const { storage, container } = setup()
  const button = (text: string) => [...container.querySelectorAll('button')].find(item => item.textContent?.trim() === text)!
  await vi.waitFor(() => expect(button('Start session').disabled).toBe(false))
  vi.spyOn(storage, 'readEvents').mockResolvedValueOnce([{
    id: 'b', schemaVersion: 1, timestamp: '2025-01-01T00:00:00.000Z', type: 'noteAdded',
    note: makeNote({ deckId: 'missing' }),
  }])
  await vi.waitFor(() => expect(button('Start session').disabled).toBe(false))
  button('Start session').click()
  await vi.waitFor(() => expect(document.activeElement).toBe(button('Return to Study')))
  expect(container.textContent).toContain('Could not load card languages.')
  expect(container.querySelector('.grades')).toBeNull()
  button('Return to Study').click()
  await vi.waitFor(() => expect(document.activeElement).toBe(container.querySelector('.routes button')))
  expect(await storage.readEvents()).toEqual([])
})

async function revealFirstCard(setupResult: { container: HTMLElement }, recognitionOnly = true) {
  const { container } = setupResult
  const button = (label: string) => [...container.querySelectorAll('button')].find(item => item.textContent?.trim() === label)!
  await vi.waitFor(() => expect(button('Start session').disabled).toBe(false))
  if (recognitionOnly) button('Production').click()
  await nextTick()
  button('Start session').click()
  await vi.waitFor(() => expect(button('Reveal answer')).toBeDefined())
  button('Reveal answer').click()
  await nextTick()
  return button
}

it('explains a clock before the card\'s last review, keeps focus and saves once after it is corrected (scheduling E2)', async () => {
  const report = vi.spyOn(console, 'error').mockImplementation(() => {})
  const view = setup()
  await addNote(makeCaptureInput(), view.services)
  const button = await revealFirstCard(view)
  // Another window grades the card at 12:30, then the clock moves back.
  const cardId = (await view.storage.readCards())[0]!.id
  await gradeCard(cardId, 'good', { ...view.services, clock: { now: () => '2026-01-01T12:30:00.000Z' } })
  const before = await view.storage.readEvents()

  button('Hard').focus()
  button('Hard').click()
  await vi.waitFor(() => expect(view.container.querySelector('[role="alert"]')?.textContent?.trim())
    .toBe('Your device clock is earlier than this card\'s last review. Nothing was saved. Check the clock, then try again.'))
  await vi.waitFor(() => expect(document.activeElement).toBe(button('Hard')))
  expect(await view.storage.readEvents()).toEqual(before)
  expect(view.container.querySelector('.answer')).not.toBeNull()
  expect(report).not.toHaveBeenCalled()

  view.services.clock.now = () => '2026-01-01T12:30:00.000Z'
  button('Hard').click()
  await vi.waitFor(() => expect(view.container.textContent).toContain('You reviewed 1 of 1 cards.'))
  expect(await view.storage.readEvents()).toHaveLength(before.length + 1)
})

it('returns focus to the chosen grade after a save fails and clears a clock message (scheduling E1)', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => {})
  const view = setup()
  await addNote(makeCaptureInput(), view.services)
  const button = await revealFirstCard(view)
  let fail!: (cause: Error) => void
  vi.spyOn(view.storage, 'appendEvent').mockImplementationOnce(() => new Promise((_, reject) => { fail = reject }))
  button('Good').focus()
  button('Good').click()
  await vi.waitFor(() => expect(fail).toBeDefined())
  // Browsers drop focus from a disabled button; jsdom keeps it, so move it away by removing a focused element.
  const other = document.body.appendChild(document.createElement('input'))
  other.focus()
  other.remove()
  expect(document.activeElement).toBe(document.body)
  fail(new Error('disk failed'))
  await vi.waitFor(() => expect(view.container.querySelector('[role="alert"]')?.textContent?.trim()).toBe('Could not save your review. Please try again.'))
  await vi.waitFor(() => expect(document.activeElement).toBe(button('Good')))
})

it('clears a grammar override offline during Study and returns to the same reviewed card', async () => {
  vi.stubGlobal('indexedDB', new IDBFactory())
  vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false)
  const fetch = vi.fn()
  vi.stubGlobal('fetch', fetch)
  const services = await createServices()
  const { storage } = services
  const lexeme = makeLexeme({ lemma: 'maison' })
  await storage.appendEvents([
    makeDeckEvent(),
    ...makeNoteEvents({ note: { targetText: 'la maison', meaning: 'house', grammar: { gender: 'm' } } }),
    { id: 'link', type: 'noteLinked', schemaVersion: 1, noteId: 'n', lexemeId: lexeme.id,
      timestamp: '2026-01-02T00:00:00.000Z', side: 'target', via: 'import' },
  ])
  await services.linking!.store.saveLexeme({ lexeme, version: '2026-01-01', inLexicon: true })
  await gradeCard('c', 'good', { ...services, clock: { now: () => '2026-01-03T00:00:00.000Z' } })
  services.clock = { now: () => '2026-06-01T00:00:00.000Z' }
  const cards = await storage.readCards()
  const events = await storage.readEvents()
  const view = mountSession(services)
  const button = await revealFirstCard(view)
  expect(view.container.textContent).toContain('Check grammar')
  button('Edit note').click()
  const { container } = view
  await vi.waitFor(() => expect(container.textContent).toContain('Linked to maison'))
  expect(button('Save').disabled).toBe(true)
  expect(container.querySelector('.hint')?.textContent).toContain('Masculine')
  button('Delete').click()
  await nextTick()
  expect(button('Save').disabled).toBe(false)
  expect(container.querySelector('.hint')).toBeNull()
  const checks = await services.linking!.store.checks()
  let release!: () => void
  const delayed = new Promise<typeof checks>(resolve => { release = () => resolve(checks) })
  vi.spyOn(services.linking!.store, 'checks').mockReturnValue(delayed)
  button('Save').click()
  await vi.waitFor(() => expect(container.textContent).toContain('Saved.'))
  expect(container.querySelector('textarea')?.matches(':disabled')).toBe(true)
  release()
  await vi.waitFor(() => expect(container.querySelector('.answer')?.textContent?.trim()).toBe('house'))
  expect(container.textContent).not.toContain('Check grammar')
  expect(document.activeElement).toBe(container.querySelector('.answer'))
  expect(container.querySelector('.prompt')?.textContent?.trim()).toBe('la maison')
  expect((await storage.readNotes())[0]).not.toHaveProperty('grammar')
  expect((await storage.readEvents()).slice(events.length).map(event => event.type)).toEqual(['noteEdited'])
  expect(await storage.readCards()).toEqual(cards)
  expect(fetch).not.toHaveBeenCalled()
})

it('edits the revealed note in place and cancels without grading', async () => {
  const view = setup()
  await addNote(makeCaptureInput(), view.services)
  const button = await revealFirstCard(view)
  button('Edit note').click()
  await vi.waitFor(() => expect(button('Save')).toBeDefined())
  const meaning = view.container.querySelectorAll('textarea')[1]!
  meaning.value = 'Corrected'
  meaning.dispatchEvent(new Event('input'))
  await nextTick()
  button('Save').click()
  await vi.waitFor(() => expect(document.activeElement?.textContent?.trim()).toBe('Corrected'))
  expect((await view.storage.readLibrary()).notes[0]?.meaning).toBe('Corrected')
  button('Edit note').click()
  await vi.waitFor(() => expect(button('Cancel')).toBeDefined())
  button('Cancel').click()
  await vi.waitFor(() => expect(document.activeElement).toBe(view.container.querySelector('.answer')))
  expect((await view.storage.readEvents()).filter(event => event.type === 'cardReviewed')).toHaveLength(0)
})

it('keeps the answer on a failed burial and counts only grades after retry', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => {})
  const view = setup()
  await addNote(makeCaptureInput(), view.services)
  await addNote(makeCaptureInput({ targetText: 'deux' }), view.services)
  const button = await revealFirstCard(view)
  vi.spyOn(view.storage, 'updateSetting').mockRejectedValueOnce(new Error('failed'))
  button('Bury for today').click()
  await vi.waitFor(() => expect(document.activeElement).toBe(button('Bury for today')))
  expect(view.container.querySelector('.answer')).not.toBeNull()
  button('Bury for today').click()
  await vi.waitFor(() => expect(document.activeElement).toBe(button('Reveal answer')))
  button('Suspend').click()
  await vi.waitFor(() => expect(view.container.textContent).toContain('You reviewed 0 of 2 cards.'))
  expect(document.activeElement).toBe(view.container.querySelector('.summary'))
  expect((await view.storage.readEvents()).filter(event => event.type === 'cardReviewed')).toHaveLength(0)
})

it('keeps the answer and queued sibling usable with the original deck fixed during Study', async () => {
  const view = setup()
  const [note, card] = makeNoteEvents()
  await view.storage.appendEvents([
    makeDeckEvent(), note, card,
    { ...card, id: '3', card: { ...card.card, id: 'other', type: 'production' } },
  ])
  const button = await revealFirstCard(view, false)
  await view.storage.appendEvents([makeDeckEvent({ id: 'travel', name: 'Travel' }, 'travel', view.services.clock.now())])
  button('Edit note').click()
  await vi.waitFor(() => expect(button('Save')).toBeDefined())
  expect(view.container.textContent).not.toContain('Travel')
  const target = view.container.querySelector('textarea')!
  target.value = 'salut'
  target.dispatchEvent(new Event('input'))
  await nextTick()
  button('Save').click()
  await vi.waitFor(() => expect(view.container.querySelector('.flashcard')?.textContent).toContain('salut'))
  expect((await view.storage.readLibrary()).notes[0]?.deckId).toBe('default')
  expect(document.activeElement).toBe(view.container.querySelector('.answer'))
  button('Good').click()
  await vi.waitFor(() => expect(document.activeElement).toBe(button('Reveal answer')))
  button('Reveal answer').click()
  await nextTick()
  expect(view.container.querySelector('.flashcard')?.textContent).toContain('salut')
  button('Suspend').click()
  await vi.waitFor(() => expect(view.container.textContent).toContain('You reviewed 1 of 2 cards.'))
  expect((await view.storage.readEvents()).filter(event => event.type === 'cardReviewed')).toHaveLength(1)
})

it('reveals every generated alternative and grades only the requested grammar card', async () => {
  const view = setup()
  const lexemeId = 'fr:travail:noun:m'
  const [note, card] = makeNoteEvents({ note: { targetText: 'travail', meaning: 'work' } })
  await view.storage.appendEvents([
    makeDeckEvent(), note, card,
    { type: 'noteLinked', id: '3', noteId: 'n', timestamp: note.timestamp, schemaVersion: 1, lexemeId, side: 'target', via: 'import' },
    { type: 'cardAdded', id: '4', schemaVersion: 2, timestamp: note.timestamp, reportedAt: note.timestamp, parentIds: [],
      card: { id: 'plural', schemaVersion: 2, noteId: 'n', type: 'plural',
        form: { lexemeId, features: 'pl', prompt: 'travail · pluriel', answers: ['travaux', 'travails'] } } },
  ])
  await view.storage.writeSettings({ preferences: {
    activeLanguages: ['de'], enabledCardTypes: ['recognition'], theme: 'light', strictness: 'strict',
  } })
  await vi.waitFor(() => expect(view.container.textContent).toContain('Plural'))
  const { click } = sessionControls(view.container)
  click('Plural')
  await nextTick()
  click('Recognition')
  await nextTick()
  click('Production')
  await nextTick()
  const button = await revealFirstCard(view, false)
  expect(view.container.querySelector('.face-label')?.textContent?.trim()).toBe('Pluriel')
  expect(view.container.querySelector('.prompt')?.textContent?.trim()).toBe('travail · pluriel')
  expect(view.container.querySelector('.cue')?.textContent?.trim()).toBe('work')
  expect(view.container.querySelector('.answer')?.textContent?.trim()).toBe('travaux, travails')
  expect(document.activeElement).toBe(view.container.querySelector('.answer'))
  button('Good').click()
  await vi.waitFor(() => expect(view.container.querySelector('.summary')).not.toBeNull())
  expect((await view.storage.readEvents()).filter(event => event.type === 'cardReviewed'))
    .toMatchObject([{ review: { cardId: 'plural', grade: 'good' } }])
})

function sessionControls(container: HTMLElement) {
  const click = (label: string) => [...container.querySelectorAll<HTMLElement>('button,label')]
    .find(item => item.textContent?.trim() === label)!.click()
  const see = (text: string) => vi.waitFor(() => expect(container.textContent).toContain(text))
  async function tags(...names: string[]) {
    await see('Note tags')
    const dialog = container.querySelector('dialog')!
    dialog.showModal = () => { dialog.open = true }
    dialog.close = () => { dialog.open = false }
    ;[...container.querySelectorAll('button')].find(button => button.textContent?.trim().startsWith('Note tags'))!.click()
    await nextTick()
    await nextTick()
    for (const name of names) {
      click(name)
      await nextTick()
    }
    click('Done')
    await nextTick()
  }
  return { click, see, tags }
}

it('keeps every tag restriction through failed reads, empty results and retry', async () => {
  const { storage, container } = setup(false, store => {
    vi.spyOn(store, 'readLibrary').mockRejectedValueOnce(new Error('offline storage failure'))
  })
  const { click, see, tags } = sessionControls(container)
  await storage.appendEvents([makeDeckEvent(), ...makeNoteEvents({ note: { tags: ['travel'] } }),
    ...makeNoteEvents({ note: { id: 'b', tags: ['work'] }, card: { id: 'other' }, noteEventId: '3', cardEventId: '4' })])
  const before = await storage.readEvents()
  vi.spyOn(console, 'error').mockImplementation(() => {})
  await see('Could not load session filters')
  expect(container.querySelector<HTMLButtonElement>('.actions .button-primary')!.disabled).toBe(true)
  click('Retry filters')
  await tags('travel', 'work')
  let rejectRead!: (cause: Error) => void
  vi.spyOn(storage, 'readEvents').mockImplementationOnce(() => new Promise((_, reject) => { rejectRead = reject }))
  const start = container.querySelector<HTMLButtonElement>('.actions .button-primary')!
  await vi.waitFor(() => expect(start.disabled).toBe(false))
  start.focus()
  start.click()
  // Simulate Chrome dropping focus as the button becomes disabled.
  start.blur()
  await nextTick()
  expect(start.disabled).toBe(true)
  expect(document.activeElement).toBe(document.body)
  await vi.waitFor(() => expect(rejectRead).toBeDefined())
  rejectRead(new Error('read failed'))
  await see('Could not start your session')
  expect(document.activeElement).toBe(start)
  click('Retry session')
  await see('No notes match these filters')
  await tags('work')
  click('Recognition')
  await nextTick()
  click('Start session')
  await see('Card 1 of 1')
  expect(container.querySelector('.face-label')?.textContent?.trim()).toBe('Production')
  expect((await storage.readEvents()).slice(before.length)).toMatchObject([{ type: 'cardAdded', card: { type: 'production' } }])
  click('End session')
  await see('New learning objective')
  click('New learning objective')
  await see('What to practise')
  click('Reset')
  await nextTick()
  click('Start session')
  await see('Card 1 of 4')
})

it('reports nothing due for the selected notes even when another note is new', async () => {
  const { services, storage, container } = setup()
  await storage.appendEvents([makeDeckEvent(), ...makeNoteEvents({ note: { tags: ['travel'] } }),
    ...makeNoteEvents({ note: { id: 'b' }, card: { id: 'other' }, noteEventId: '3', cardEventId: '4' })])
  await gradeCard('c', 'good', services)
  const { click, see } = sessionControls(container)
  await sessionControls(container).tags('travel')
  sessionControls(container).click('Production')
  await nextTick()
  click('Start session')
  await see('No cards are due')
  expect(container.textContent).not.toContain('Reveal answer')
})

it('includes all persons of a tense offline and retries the same criteria', async () => {
  vi.stubGlobal('indexedDB', new IDBFactory())
  vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false)
  vi.spyOn(console, 'error').mockImplementation(() => {})
  const fetch = vi.fn()
  vi.stubGlobal('fetch', fetch)
  const services = await createServices()
  const { storage } = services
  const lexeme = makeLexeme({ lemma: 'aimer', pos: 'verb' })
  const timestamp = '2026-01-02T00:00:00.000Z'
  await storage.appendEvents([makeDeckEvent(), ...makeNoteEvents({ note: { targetText: 'aimer' } }),
    { id: '3', type: 'noteLinked', schemaVersion: 1, noteId: 'n', lexemeId: lexeme.id, timestamp, side: 'target', via: 'import' },
    { id: '4', type: 'cardAdded', schemaVersion: 2, timestamp, reportedAt: timestamp, parentIds: [],
      card: { id: 'p', noteId: 'n', schemaVersion: 2, type: 'conjugation',
        form: { lexemeId: lexeme.id, features: 'ind.pres.1.sg', prompt: 'aimer · je', answers: ['aime'] } } },
    { id: '5', type: 'cardAdded', schemaVersion: 2, timestamp, reportedAt: timestamp, parentIds: [],
      card: { id: 'q', noteId: 'n', schemaVersion: 2, type: 'conjugation',
        form: { lexemeId: lexeme.id, features: 'ind.pres.3.sg', prompt: 'aimer · il', answers: ['aime'] } } },
  ])
  const store = services.linking!.store
  await store.saveLexeme({ lexeme, version: '2026-01-01', inLexicon: true })
  const { container } = mountSession(services)
  const { click, see } = sessionControls(container)
  await see('Conjugation')
  click('Recognition')
  click('Production')
  click('Conjugation')
  await see('2 questions')
  vi.spyOn(store, 'savedLexemes').mockRejectedValueOnce(new Error('read failed'))
  click('Start session')
  await see('Could not start your session')
  click('Retry session')
  await see('Card 1 of 2')
  expect(container.querySelector('.prompt')?.textContent?.trim()).toBe('aimer')
  expect(container.querySelectorAll('.cue')[1]?.textContent?.trim()).toMatch(/^(je|il)$/)
  click('Reveal answer')
  await vi.waitFor(() => expect(document.activeElement).toBe(container.querySelector('.answer')))
  expect([...container.querySelectorAll('.face > *')].map(item => item.className)).toEqual(['answer', 'prompt reminder', 'cue', 'cue'])
  expect(fetch).not.toHaveBeenCalled()
})

it('keeps a fixed queue and lets the learner remove the last tag after it disappears', async () => {
  const { storage, container } = setup()
  const { click, see } = sessionControls(container)
  await storage.appendEvents([makeDeckEvent(), ...makeNoteEvents({ note: { tags: ['travel'] } })])
  await sessionControls(container).tags('travel')
  sessionControls(container).click('Production')
  await nextTick()
  click('Start session')
  await see('Card 1 of 1')
  const note = (await storage.readNotes())[0]!
  await storage.appendNoteEdit(note, { ...note, tags: [] }, 'edit', '2026-01-03T00:00:00.000Z')
  expect(container.textContent).toContain('bonjour')
  click('End session')
  await see('travel')
  await repeatLast(container)
  await see('No notes match these filters')
  await sessionControls(container).tags('travel')
  click('Start session')
  await see('Card 1 of 1')
})

it('keeps Start session available when saving defaults fails with filters enabled', async () => {
  const { storage, container } = setup()
  const { click, see } = sessionControls(container)
  vi.spyOn(console, 'error').mockImplementation(() => {})
  await see('What to practise')
  const size = container.querySelector<HTMLInputElement>('#session-size')!
  size.value = '11'; size.dispatchEvent(new Event('input'))
  await nextTick()
  vi.spyOn(storage, 'updateSetting').mockRejectedValueOnce(new Error('disk full'))
  click('Save session defaults')
  await see('Could not save session defaults')
  expect(container.querySelector('.actions .button-primary')?.textContent?.trim()).toBe('Start session')
  click('Save session defaults')
  await see('Session defaults saved.')
})

it('restores the Add a note action after clearing filters in an empty Library', async () => {
  const { container } = setup()
  const { click, see } = sessionControls(container)
  await see('What to practise')
  click('Recognition')
  await nextTick()
  click('Start session')
  await see('No notes match')
  click('Reset')
  await nextTick()
  click('Start session')
  await see('Add a note to start studying')
  expect([...container.querySelectorAll('button')].some(button => button.textContent?.trim() === 'Add a note')).toBe(true)
})

it('narrows note form to linked nouns and reveals the complete noun for Gender', async () => {
  vi.stubGlobal('indexedDB', new IDBFactory())
  vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false)
  const services = await createServices()
  const { storage } = services
  const lexeme = makeLexeme({ id: 'de:Zug:noun:m', lemma: 'Zug', gender: 'm', forms: { pl: ['Züge'] } })
  const timestamp = '2026-01-02T00:00:00.000Z'
  await storage.appendEvents([
    makeDeckEvent({ targetLanguageCode: 'de' }),
    ...makeNoteEvents({ note: { targetText: 'Zug', meaning: 'train' }, card: { type: 'production' } }),
    ...makeNoteEvents({ note: { id: 'other', targetText: 'Bahnhof', grammar: { pos: 'noun' } },
      card: { id: 'b', type: 'production' }, noteEventId: '3', cardEventId: '4' }),
    { id: '5', type: 'noteLinked', schemaVersion: 1, noteId: 'n', lexemeId: lexeme.id, timestamp, side: 'target', via: 'import' },
    { id: '6', type: 'cardAdded', schemaVersion: 2, timestamp, reportedAt: timestamp, parentIds: [],
      card: { id: 'article', noteId: 'n', schemaVersion: 2, type: 'article',
        form: { lexemeId: lexeme.id, features: 'def.nom.sg', prompt: 'Zug · Nominativ Singular · Artikel', answers: ['der'] } } },
  ])
  await services.linking!.store.saveLexeme({ lexeme, version: '2026-01-01', inLexicon: true })
  const before = await storage.readEvents()
  const { container } = mountSession(services)
  const { click, see } = sessionControls(container)
  await see('2 notes · 4 questions')
  click('Recognition')
  click('Gender')
  await see('1 linked noun · 2 questions')
  click('Production')
  await see('1 linked noun · 1 question')
  click('Plural')
  await see('1 linked noun · 2 questions')
  const dialog = container.querySelector('dialog')!
  dialog.showModal = () => { dialog.open = true }
  dialog.close = () => { dialog.open = false }
  click('Preview')
  await see('der Zug')
  expect(dialog.textContent).not.toContain('To create')
  click('Done')
  await nextTick()
  click('Plural')
  await nextTick()
  click('Start session')
  await see('Reveal answer')
  await see('___ Zug')
  expect(container.textContent).not.toContain('der Zug')
  expect(container.textContent).not.toContain('masculine')
  click('Reveal answer')
  await see('der Zug')
  expect(container.querySelector('.answer')?.textContent?.trim()).toBe('der Zug')
  expect(container.querySelector('.detail')).toBeNull()
  expect(container.querySelector('.reminder')?.textContent?.trim()).toBe('___ Zug')
  expect(await storage.readEvents()).toEqual(before)
  click('Edit note')
  await see('Clear choice')
  click('Clear choice')
  await nextTick()
  click('Save')
  await see('Skipped 1 grammar question.')
  expect(document.activeElement).toBe(container.querySelector('.summary'))
  expect((await storage.readEvents()).slice(before.length).map(event => event.type)).toEqual(['noteUnlinked'])
})

it.each(['before', 'during', 'after', 'ungraded'])('saves a filter %s and launches the renamed selection in one tap', async when => {
  const { container, services, storage } = setup()
  const { click, see } = sessionControls(container)
  await addNote(makeCaptureInput(), services)
  await see('What to practise')
  click('Back')
  await see('Review decks')
  expect(container.textContent).not.toContain('Repeat last selection')
  const size = container.querySelector<HTMLInputElement>('#session-size')!
  const minimum = container.querySelector<HTMLInputElement>('#minimum-new')!
  expect([size.value, minimum.value]).toEqual(['10', '5'])
  for (const input of [minimum, size]) {
    expect(input.disabled).toBe(false)
    input.value = '1'
    input.dispatchEvent(new Event('input'))
  }
  click('Review decks')
  await see('Save as filter')
  expect(container.textContent).not.toContain('What to practise')
  if (when === 'before') container.querySelector<HTMLInputElement>('.filter-save input')!.click()
  click('Start session')
  await see('Reveal answer')
  if (when === 'during') {
    click('Reveal answer')
    await nextTick()
    click('Save filter')
    await see('Good')
  }
  if (when === 'after') {
    click('Reveal answer')
    await nextTick()
    click('Good')
    await see('Session complete')
    click('Save filter')
    await nextTick()
    click('Done')
    await addNote(makeCaptureInput({ targetText: 'salut' }), services)
  } else {
    click('End session')
  }
  await see('Repeat last selection')
  if (when === 'ungraded') click('Save filter')
  await nextTick()
  await vi.waitFor(() => {
    const saved = [...container.querySelectorAll('button')].find(button => button.textContent.trim() === 'Saved filters')
    expect(saved?.disabled).toBe(false)
  })
  click('Saved filters')
  await see('Rename')
  expect(container.querySelectorAll('.saved-row')).toHaveLength(1)
  expect(container.textContent).toContain('All decks · Deck review')
  click('Rename')
  await nextTick()
  const input = container.querySelector<HTMLInputElement>('form input')!
  input.value = 'Daily review'
  input.dispatchEvent(new Event('input'))
  await nextTick()
  click('Save name')
  await see('Daily review')
  click('Daily review')
  await see('Reveal answer')
  expect(container.textContent).toContain('Saved · Daily review')
  expect((await storage.readSettings()).studySession).toEqual({ size: 1, minimumNew: 1 })
})

it.each(['New learning objective', 'Review decks', 'Saved filters'])('moves keyboard focus to the %s heading', async label => {
  const { container } = setup()
  await nextTick()
  sessionControls(container).click('Back')
  await nextTick()
  const action = [...container.querySelectorAll('button')].find(button => button.textContent?.trim() === label)!
  action.focus()
  action.click()
  await nextTick()
  const heading = container.querySelector('.routes h2')
  expect(heading?.textContent).toBe(label)
  expect(document.activeElement).toBe(heading)
})

it.each(['Repeat', 'Saved filters'])('focuses retry after a failed launch from %s', async route => {
  const { container, storage, services } = setup()
  const { click, see } = sessionControls(container)
  await addNote(makeCaptureInput(), services)
  await see('What to practise')
  click('Production')
  await nextTick()
  container.querySelector<HTMLInputElement>('.filter-save input')!.click()
  click('Start session')
  await see('Reveal answer')
  click('End session')
  await see('Repeat last selection')
  if (route === 'Saved filters') {
    click('Saved filters')
    await see('Rename')
  }
  const launch = container.querySelector<HTMLButtonElement>(route === 'Repeat' ? '.routes .button-primary' : '.saved-row button')!
  await vi.waitFor(() => expect(launch.disabled).toBe(false))
  vi.spyOn(console, 'error').mockImplementation(() => {})
  vi.spyOn(storage, 'readEvents').mockRejectedValueOnce(new Error('read failed'))
  launch.focus()
  launch.click()
  await see('Retry session')
  expect(document.activeElement).toBe(container.querySelector('.actions .button-primary'))
  click('Retry session')
  await see('Reveal answer')
})

it('saves without starting, merges equivalent edits and deletes only the filter', async () => {
  const { container, storage, services } = setup()
  const { click, see } = sessionControls(container)
  await addNote(makeCaptureInput(), services)
  await see('What to practise')
  click('Save without starting')
  await see('Duplicate')
  const before = await storage.readCards()
  click('Duplicate')
  await see('Production')
  click('Production')
  await nextTick()
  click('Save filter')
  await vi.waitFor(() => expect(container.querySelectorAll('.saved-row')).toHaveLength(2))
  const row = container.querySelectorAll('.saved-row')[1]!
  ;[...row.querySelectorAll('button')].find(button => button.textContent.trim() === 'Edit')!.click()
  await see('What to practise')
  click('Production')
  await nextTick()
  click('Save filter')
  await see('already exists')
  expect(container.querySelectorAll('.saved-row')).toHaveLength(1)
  const backup = readJsonBackup(writeJsonBackup(await storage.readEvents(), {}))
  const restored = createMemoryStorage(services.scheduler)
  const target = { ...services, storage: restored }
  const check = await checkBackup(target, backup, new AbortController().signal)
  if (!check?.ok) throw new Error('Invalid backup')
  await restored.restoreBackup(backup, expectationOf(check.plan))
  const repeated = await checkBackup(target, backup, new AbortController().signal)
  if (!repeated?.ok) throw new Error('Invalid repeated backup')
  expect(repeated.plan.events).toEqual([])
  await restored.restoreBackup(backup, expectationOf(repeated.plan))
  const filters = await loggedFilters(() => target).update(data => data)
  expect(filters.saved.map(item => item.name)).toEqual(['All decks · Recognition · Production'])
  expect(await restored.readCards()).toEqual(before)
  const append = storage.appendStudyChanges.bind(storage)
  let release!: () => void
  const waiting = new Promise<void>(resolve => { release = resolve })
  vi.spyOn(storage, 'appendStudyChanges').mockImplementationOnce(async (...args) => {
    await waiting
    await append(...args)
  })
  click('Delete')
  await nextTick()
  expect([...container.querySelectorAll('.saved-row button')].every(button => button.hasAttribute('disabled'))).toBe(true)
  expect(container.querySelector('.routes button')?.hasAttribute('disabled')).toBe(true)
  expect(container.textContent).toContain('Deleting filter…')
  release()
  await vi.waitFor(() => expect(container.querySelectorAll('.saved-row')).toHaveLength(0))
  expect(await storage.readCards()).toEqual(before)
  const events = await storage.readEvents()
  expect(events.slice(-4).map(event => event.type)).toEqual(['filterSaved', 'filterSaved', 'filterDeleted', 'filterDeleted'])
  expect(readJsonBackup(writeJsonBackup(events, {})).events).toEqual(events)
})

it('imports a local filter once and retains an edit across a failed write', async () => {
  const practice = { decks: [], tags: [], objectives: ['recognition'], tenses: [], cases: [], adjectiveCases: [], strengths: [] }
  localStorage.setItem('study.filters.v1', JSON.stringify({ saved: [{ name: 'Reading', practice }] }))
  const { container, storage } = setup()
  const { click, see } = sessionControls(container)
  await see('What to practise')
  click('Back')
  await see('Saved filters')
  click('Saved filters')
  await see('Reading')
  click('Edit')
  await see('Edit filter')
  click('Production')
  await nextTick()
  const append = storage.appendStudyChanges.bind(storage)
  vi.spyOn(storage, 'appendStudyChanges').mockRejectedValueOnce(new Error('full'))
  click('Save filter')
  await see('Could not save session filters')
  expect(container.textContent).toContain('Edit filter')
  expect(document.activeElement?.textContent?.trim()).toBe('Retry filters')
  expect((await storage.readEvents()).map(event => event.type)).toEqual(['filterSaved'])
  let release!: () => void
  const waiting = new Promise<void>(resolve => { release = resolve })
  vi.mocked(storage.appendStudyChanges).mockImplementationOnce(async (...args) => {
    await waiting
    await append(...args)
  })
  click('Retry filters')
  await nextTick()
  const back = [...container.querySelectorAll('button')].find(button => button.textContent.trim() === 'Back')!
  expect(back.disabled).toBe(true)
  back.click()
  release()
  await see('Rename')
  expect(container.textContent).toContain('All decks · Recognition · Production')
  expect(container.querySelectorAll('.saved-row')).toHaveLength(1)
  expect((await storage.readEvents()).map(event => event.type).sort()).toEqual(['filterDeleted', 'filterSaved', 'filterSaved'])
})

it('saving a running session as a filter preserves a newer Repeat from another window', async () => {
  const { container, services } = setup()
  const { click, see } = sessionControls(container)
  await addNote(makeCaptureInput(), services)
  await see('What to practise')
  click('Start session')
  await see('Reveal answer')
  const latest = { name: 'Travel', practice: { ...defaultPractice(), tags: ['travel'] } }
  localStorage.setItem('study.filters.v1', JSON.stringify({ saved: [], last: latest }))
  const append = services.storage.appendStudyChanges.bind(services.storage)
  let release!: () => void
  const waiting = new Promise<void>(resolve => { release = resolve })
  const write = vi.spyOn(services.storage, 'appendStudyChanges').mockImplementationOnce(async (...args) => {
    await waiting
    await append(...args)
  })
  click('Save filter')
  await nextTick()
  expect(container.querySelector('.filter-save button')?.hasAttribute('disabled')).toBe(true)
  expect(container.textContent).toContain('Saving filter…')
  expect(container.textContent).toContain('Reveal answer')
  click('Save filter')
  release()
  await see('Saved ·')
  expect(write).toHaveBeenCalledTimes(1)
  click('End session')
  await see('Repeat last selection')
  expect(container.querySelector('.routes .button-primary')?.textContent).toContain('Travel')
})

it('refreshes missing counts when generation succeeds but starting fails afterwards', async () => {
  vi.stubGlobal('indexedDB', new IDBFactory())
  vi.spyOn(console, 'error').mockImplementation(() => {})
  const services = await createServices()
  const { storage } = services
  const lexeme = makeLexeme({ lemma: 'aimer', pos: 'verb', forms: { 'ind.pres.1.sg': ['aime'] } })
  await storage.appendEvents([makeDeckEvent(), ...makeNoteEvents({ note: { targetText: 'aimer' } }),
    { type: 'noteLinked', id: 'link', schemaVersion: 1, timestamp: '2026-01-02T00:00:00.000Z',
      side: 'target', via: 'import', noteId: 'n', lexemeId: lexeme.id }])
  await services.linking!.store.saveLexeme({ lexeme, version: '2026-01-01', inLexicon: true })
  const { container } = mountSession(services)
  const { click, see } = sessionControls(container)
  await see('Conjugation')
  click('Recognition')
  click('Production')
  click('Conjugation')
  await see('1 linked verb · 1 question')
  vi.spyOn(storage, 'updateSetting').mockRejectedValueOnce(new Error('full'))
  click('Start session')
  await see('Could not start your session')
  expect(await storage.readCards()).toHaveLength(2)
  await vi.waitFor(() => expect(container.querySelector('.overview strong')?.textContent).toBe('1 linked verb · 1 question'))
  expect(container.textContent).not.toContain('to create')
  click('Retry session')
  await see('Reveal answer')
  expect(await storage.readCards()).toHaveLength(2)
})

it('keeps saved filters accessible when local Repeat data is unreadable', async () => {
  const item = { name: 'Reading', practice: defaultPractice() }
  const { storage, services } = setup()
  const logged = loggedFilters(() => services)
  await logged.update(() => ({ saved: [item] }))
  localStorage.setItem('study.filters.v1', '{broken')
  const before = await storage.readEvents()
  const loaded = await logged.update(data => data)
  expect(loaded.repeatProblem).toBe('read')
  expect(loaded.saved.map(entry => entry.name)).toEqual(['Reading'])
  expect(localStorage.getItem('study.filters.v1')).toBe('{broken')
  expect(await storage.readEvents()).toEqual(before)
})

it('imports valid legacy filters even with a damaged local Repeat entry', async () => {
  const item = { name: 'Reading', practice: defaultPractice() }
  const raw = JSON.stringify({ saved: [item], last: { name: 'broken' } })
  localStorage.setItem('study.filters.v1', raw)
  const { container, storage } = setup()
  const { click, see } = sessionControls(container)
  await see('Could not read local Repeat data')
  click('Back')
  await see('Saved filters')
  click('Saved filters')
  await see('Reading')
  expect(localStorage.getItem('study.filters.v1')).toBe(raw)
  localStorage.setItem('study.filters.v1', JSON.stringify({ saved: [], last: item }))
  const update = vi.spyOn(storage, 'appendStudyChanges').mockRejectedValue(new Error('db offline'))
  const retryLocal = [...container.querySelectorAll('button')].find(button => button.textContent.trim() === 'Retry local data')!
  retryLocal.focus()
  retryLocal.click()
  await vi.waitFor(() => expect(document.activeElement).toBe(container.querySelector('.routes h2')))
  expect(container.textContent).not.toContain('Retry local data')
  expect(update).not.toHaveBeenCalled()
  expect((await storage.readEvents()).map(event => event.type)).toEqual(['filterSaved'])
})

it('keeps a newer Repeat selection when another window repairs local data', async () => {
  const first = { name: 'First', practice: defaultPractice() }
  localStorage.setItem('study.filters.v1', JSON.stringify({ saved: [null], last: first }))
  const { services } = setup()
  const logged = loggedFilters(() => services)
  const loaded = await logged.update(data => data)
  expect(loaded.repeatProblem).toBe('read')
  const newer = { name: 'Second', practice: { ...defaultPractice(), tags: ['travel'] } }
  localStorage.setItem('study.filters.v1', JSON.stringify({ saved: [], last: newer }))
  const recovered = await logged.update(data => data)
  expect(recovered.last?.name).toBe('Second')
  expect(logged.read().last?.name).toBe('Second')
})

it('retries a failed Repeat write without reporting a committed filter as lost', async () => {
  const { storage, services } = setup()
  const logged = loggedFilters(() => services)
  const item = { name: 'Reading', practice: defaultPractice() }
  vi.spyOn(Storage.prototype, 'setItem').mockImplementationOnce(() => { throw new Error('full') })
  const result = await logged.update(() => ({ saved: [item], last: item }))
  expect(result.repeatProblem).toBe('write')
  expect(result.saved).toEqual([item])
  expect((await storage.readEvents()).map(event => event.type)).toEqual(['filterSaved'])
  const update = vi.spyOn(storage, 'appendStudyChanges').mockRejectedValue(new Error('db offline'))
  const recovered = logged.retryLocal(result)
  expect(recovered.repeatProblem).toBeUndefined()
  expect(update).not.toHaveBeenCalled()
  expect(logged.read().last?.name).toBe('Reading')
  expect(await storage.readEvents()).toHaveLength(1)
})

it('does not replace a newer session in another window when retrying a pending Repeat write', async () => {
  const { services } = setup()
  const logged = loggedFilters(() => services)
  const reading = { name: 'Reading', practice: defaultPractice() }
  const travel = { name: 'Travel', practice: { ...defaultPractice(), tags: ['travel'] } }
  vi.spyOn(Storage.prototype, 'setItem').mockImplementationOnce(() => { throw new Error('full') })
  const result = await logged.update(data => ({ ...data, last: reading }))
  expect(result.repeatProblem).toBe('write')
  localStorage.setItem('study.filters.v1', JSON.stringify({ saved: [], last: travel }))
  expect(logged.retryLocal(result).last?.name).toBe('Travel')
  expect(logged.read().last?.name).toBe('Travel')
})

async function reachFilterSave(where: string) {
  const { container, storage, services } = setup()
  const { click, see } = sessionControls(container)
  await addNote(makeCaptureInput(), services)
  await see('What to practise')
  sessionControls(container).click('Production')
  await nextTick()
  click('Start session')
  await see('Reveal answer')
  if (where === 'summary') {
    click('Reveal answer')
    await see('Good')
    click('Good')
    await see('Session complete')
  } else if (where === 'home') {
    click('End session')
    await see('Repeat last selection')
  }
  return { container, storage, services, click, see }
}

it.each(['study', 'summary', 'home'])('shows the matching filter name after a concurrent save from %s', async where => {
  const { container, services, click, see } = await reachFilterSave(where)
  const other = loggedFilters(() => services)
  await other.update(data => ({ ...data, saved: [{ name: 'Travel', practice: data.last!.practice }] }))
  click('Save filter')
  await see('A filter with these settings already exists. Using “Travel”.')
  expect([...container.querySelectorAll('[role="status"]')].some(el => el.textContent.includes('Using “Travel”'))).toBe(true)
  expect((await other.update(data => data)).saved.map(item => item.name)).toEqual(['Travel'])
})

it.each(['study', 'summary', 'home'])('restores keyboard focus after retrying Save filter from %s', async where => {
  const { container, storage, click, see } = await reachFilterSave(where)
  vi.spyOn(storage, 'appendStudyChanges').mockRejectedValueOnce(new Error('offline'))
  click('Save filter')
  await see('Could not save session filters')
  const retry = [...container.querySelectorAll('button')].find(button => button.textContent.trim() === 'Retry filters')!
  retry.focus()
  retry.click()
  await vi.waitFor(() => expect(container.textContent).not.toContain('Retry filters'))
  const target = where === 'summary' ? '.summary' : where === 'home' ? '.routes button' : '.reveal-card'
  expect(document.activeElement).toBe(container.querySelector(target))
})

it('recovers legacy filters after a transient migration read failure', async () => {
  const { services, storage } = setup()
  const logged = loggedFilters(() => services)
  const item = { name: 'Reading', practice: defaultPractice() }
  localStorage.setItem('study.filters.v1', JSON.stringify({ saved: [item] }))
  vi.spyOn(Storage.prototype, 'getItem').mockImplementationOnce(() => { throw new Error('busy') })
  const result = await logged.update(data => data)
  expect(result.repeatProblem).toBe('import')
  const recovered = await logged.update(data => data)
  expect(recovered.saved.map(filter => filter.name)).toEqual(['Reading'])
  expect((await storage.readEvents()).map(event => event.type)).toEqual(['filterSaved'])
})

it.each(['Could not start your session', 'Add a note to start studying'])('clears %s after saving without starting', async feedback => {
  const { container, storage } = setup()
  const { click, see } = sessionControls(container)
  await see('What to practise')
  if (feedback.startsWith('Could')) vi.spyOn(storage, 'readEvents').mockRejectedValueOnce(new Error('busy'))
  click('Start session')
  await see(feedback)
  click('Save without starting')
  await see('Duplicate')
  expect(container.textContent).not.toContain(feedback)
  expect(document.activeElement).toBe(container.querySelector('.routes h2'))
})

it('refreshes Study objectives after linking without resetting the chosen directions', async () => {
  vi.stubGlobal('indexedDB', new IDBFactory())
  vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false)
  const services = await createServices()
  const { storage } = services
  const { store, background } = services.linking!
  await storage.appendEvents([makeDeckEvent(), ...makeNoteEvents({ note: { targetText: 'oasis' } }),
    ...makeNoteEvents({ note: { id: 'm', targetText: 'tour' }, card: { id: 'b' }, noteEventId: '3', cardEventId: '4' })])
  await vi.waitFor(() => expect(background.busy).toBe(false))
  background.busy = true
  const { container } = mountSession(services)
  const { click, see } = sessionControls(container)
  await see('2 notes · 4 questions')
  click('Recognition')
  expect(container.textContent).not.toContain('Gender')
  const version = '2026-01-01'
  const candidates = ['m', 'f'].map(gender => makeLexeme({ lemma: 'tour', gender }))
  await store.saveCheck('m', { version, cleanedText: { kind: 'word', lemma: 'tour', hints: {} }, candidates,
    candidateIds: candidates.map(word => word.id) })
  const note = (await storage.readNotes()).find(item => item.id === 'n')!
  const word = makeLexeme()
  await store.linkBatch([{ note, id: 'link', check: { version, cleanedText: { kind: 'word', lemma: 'oasis', hints: {} },
    candidates: [word], candidateIds: [word.id] } }], '2026-01-02T00:00:00.000Z')
  background.busy = false
  await see('Grammar to review · 1')
  await see('Gender')
  expect(container.querySelector('button[aria-pressed=false]')?.textContent).toContain('Recognition')
})
