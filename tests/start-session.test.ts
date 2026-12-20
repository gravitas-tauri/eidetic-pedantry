// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest'
import { createApp, nextTick, shallowRef } from 'vue'
import StartSession from '../src/app/StartSession.vue'
import { servicesKey } from '../src/app/providers'
import { createFsrsScheduler } from '../src/infra/scheduler/fsrs'
import { createMemoryStorage } from '../src/infra/storage/memory'
import { addNote } from '../src/modules/capture'

let cleanup: (() => void) | undefined
afterEach(() => { cleanup?.(); cleanup = undefined; vi.restoreAllMocks() })

function setup(invalidSettings = false, configure?: (storage: ReturnType<typeof createMemoryStorage>) => void) {
  const scheduler = createFsrsScheduler()
  const storage = createMemoryStorage(scheduler)
  if (invalidSettings) void storage.writeSettings({ studySession: { size: 0, minimumNew: 0 } })
  configure?.(storage)
  let id = 0
  const services = { scheduler, storage, clock: { now: () => '2026-01-01T12:00:00.000Z' }, ids: { generate: () => `id-${String(++id).padStart(4, '0')}` } }
  const container = document.createElement('div')
  document.body.append(container)
  const app = createApp(StartSession)
  app.provide(servicesKey, shallowRef(services))
  app.mount(container)
  cleanup = () => { app.unmount(); container.remove() }
  return { services, storage, container, app }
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
  await addNote({ targetText: 'bonjour', meaning: 'hello', baseLanguageCode: 'en', targetLanguageCode: 'fr', context: '', source: '' }, services)
  const start = container.querySelector('button')!
  start.focus()
  start.click()
  await vi.waitFor(() => {
    const reveal = [...container.querySelectorAll('button')].find(button => button.textContent?.trim() === 'Reveal answer')
    expect(reveal).toBeDefined()
    expect(document.activeElement).toBe(reveal)
  })
})

it('prepares a session from saved cards, showing pending and empty states', async () => {
  const { services, storage, container } = setup()
  const button = container.querySelector('button')!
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
  release()
  await vi.waitFor(() => expect(container.textContent).toContain('Add a note to start studying'))
  await addNote({ targetText: 'bonjour', meaning: 'hello', baseLanguageCode: 'en', targetLanguageCode: 'fr', context: '', source: '' }, services)
  button.click()
  await vi.waitFor(() => expect(container.textContent).toContain('Session started with 1 card'))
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
  await addNote({ targetText: 'bonjour', meaning: 'hello', baseLanguageCode: 'en', targetLanguageCode: 'fr', context: '', source: '' }, services)
  container.querySelector('button')!.click()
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
  const button = container.querySelector('button')!
  await vi.waitFor(() => expect(button.disabled).toBe(false))
  button.click()
  await vi.waitFor(() => expect(container.querySelector('[role="alert"]')?.textContent).toContain('Could not start'))
  expect(console.error).toHaveBeenCalledWith('[Start session]', failure)
  button.click()
  await vi.waitFor(() => expect(container.textContent).toContain('Add a note to start studying'))
})

it('validates and saves the session settings as a pair', async () => {
  const { services, storage, container } = setup()
  await addNote({ targetText: 'bonjour', meaning: 'hello', baseLanguageCode: 'en', targetLanguageCode: 'fr', context: '', source: '' }, services)
  await vi.waitFor(() => expect(container.querySelector('#session-size')).not.toBeNull())
  const size = container.querySelector('#session-size') as HTMLInputElement
  const minimum = container.querySelector('#minimum-new') as HTMLInputElement
  size.value = '2'; size.dispatchEvent(new Event('input'))
  minimum.value = '3'; minimum.dispatchEvent(new Event('input'))
  container.querySelector('button')!.click()
  await nextTick()
  expect(container.textContent).toContain('Minimum new cards must')
  expect(await storage.readSettings()).toEqual({})
  minimum.value = '1'; minimum.dispatchEvent(new Event('input'))
  container.querySelector('button')!.click()
  await vi.waitFor(() => expect(container.textContent).toContain('Session started'))
  expect((await storage.readSettings()).studySession).toEqual({ size: 2, minimumNew: 1 })
})

it('saves defaults without starting a session and reports storage failure', async () => {
  const { storage, container } = setup()
  await vi.waitFor(() => expect(container.querySelector('#session-size')).not.toBeNull())
  const save = [...container.querySelectorAll('button')].find(button => button.textContent?.trim() === 'Save session defaults')!
  const failure = new Error('disk full')
  const report = vi.spyOn(console, 'error').mockImplementation(() => {})
  vi.spyOn(storage, 'writeSettings').mockRejectedValueOnce(failure)
  save.click()
  await vi.waitFor(() => expect(container.textContent).toContain('Could not save session defaults'))
  expect(report).toHaveBeenCalledWith('[Save session settings]', failure)
  expect(await storage.readSettings()).toEqual({})
  save.click()
  await vi.waitFor(() => expect(container.textContent).toContain('Session defaults saved.'))
  expect((await storage.readSettings()).studySession).toEqual({ size: 10, minimumNew: 5 })
})

it('explains when all reviewed cards are due in the future', async () => {
  const { services, container } = setup()
  await addNote({ targetText: 'bonjour', meaning: 'hello', baseLanguageCode: 'en', targetLanguageCode: 'fr', context: '', source: '' }, services)
  await vi.waitFor(() => expect(container.querySelector('#session-size')).not.toBeNull())
  container.querySelector('button')!.click()
  await vi.waitFor(() => expect(container.textContent).toContain('Reveal answer'))
  ;[...container.querySelectorAll('button')].find(button => button.textContent?.trim() === 'Reveal answer')!.click()
  await nextTick()
  ;[...container.querySelectorAll('button')].find(button => button.textContent?.trim() === 'Easy')!.click()
  await vi.waitFor(() => expect(container.textContent).toContain('Session complete'))
  ;[...container.querySelectorAll('button')].find(button => button.textContent?.trim() === 'Done')!.click()
  await nextTick()
  container.querySelector('button')!.click()
  await vi.waitFor(() => expect(container.textContent).toContain('No cards are due. Next card due:'))
})

it('ends an ungraded revealed session without saving', async () => {
  const { services, storage, container } = setup()
  await addNote({ targetText: 'bonjour', meaning: 'hello', baseLanguageCode: 'en', targetLanguageCode: 'fr', context: '', source: '' }, services)
  container.querySelector('button')!.click()
  await vi.waitFor(() => expect(container.textContent).toContain('bonjour'))
  expect(container.textContent).not.toContain('Start a new session')
  ;[...container.querySelectorAll('button')].find(item => item.textContent?.trim() === 'Reveal answer')!.click()
  await nextTick()
  ;[...container.querySelectorAll('button')].find(item => item.textContent?.trim() === 'End session')!.click()
  await nextTick()
  expect(container.textContent).toContain('Start session')
  expect(container.textContent).not.toContain('Session ended')
  expect((await storage.readEvents()).filter(event => event.type === 'cardReviewed')).toHaveLength(0)
})

it('disables ending during a save and allows ending after a failure', async () => {
  const { services, storage, container } = setup()
  await addNote({ targetText: 'bonjour', meaning: 'hello', baseLanguageCode: 'en', targetLanguageCode: 'fr', context: '', source: '' }, services)
  container.querySelector('button')!.click()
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
    await addNote({ targetText: front, meaning: 'answer', baseLanguageCode: 'en', targetLanguageCode: 'fr', context: '', source: '' }, services)
  }
  vi.spyOn(services.clock, 'now').mockReturnValue('2026-01-01T12:01:00.000Z')
  container.querySelector('button')!.click()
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
    await addNote({ targetText: front, meaning: 'answer', baseLanguageCode: 'en', targetLanguageCode: 'fr', context: '', source: '' }, services)
  }
  vi.spyOn(services.clock, 'now').mockReturnValue('2026-01-01T12:01:00.000Z')
  const button = (label: string) => [...container.querySelectorAll('button')].find(item => item.textContent?.trim() === label)!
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
  expect(document.activeElement).toBe(button('Start session'))
  expect(container.textContent).not.toContain('Session complete')
  expect((await storage.readEvents()).filter(event => event.type === 'cardReviewed')).toHaveLength(4)
  await addNote({ targetText: 'five', meaning: 'answer', baseLanguageCode: 'en', targetLanguageCode: 'fr', context: '', source: '' }, services)
  vi.spyOn(services.clock, 'now').mockReturnValue('2026-01-01T12:02:00.000Z')
  button('Start session').click()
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
    await addNote({ targetText: front, meaning: 'answer', baseLanguageCode: 'en', targetLanguageCode: 'fr', context: '', source: '' }, services)
  }
  vi.spyOn(services.clock, 'now').mockReturnValue('2026-01-01T12:01:00.000Z')
  const button = (label: string) => [...container.querySelectorAll('button')].find(item => item.textContent?.trim() === label)!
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
  await addNote({ targetText: 'bonjour', meaning: 'hello', baseLanguageCode: 'en', targetLanguageCode: 'fr', context: '', source: '' }, services)
  container.querySelector('button')!.click()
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
  expect(container.textContent).toContain('Start session')
  expect(container.textContent).not.toContain('Session complete')
  expect((await storage.readEvents()).filter(event => event.type === 'cardReviewed')).toHaveLength(1)
})
it.each([
  ['recognition', 'German → French', 'der Lehrer', 'de', 'le professeur', 'fr'],
  ['production', 'French → German', 'le professeur', 'fr', 'der Lehrer', 'de'],
] as const)('presents %s in the owning deck languages without writing a review', async (type, direction, prompt, from, answer, to) => {
  const { storage, container } = setup()
  const base = { schemaVersion: 1 as const, timestamp: '2025-01-01T00:00:00.000Z' }
  await storage.appendEvents([
    { ...base, id: 'a', type: 'deckChanged', deck: { id: 'words', name: 'Words', schemaVersion: 2, targetLanguageCode: 'de', baseLanguageCode: 'fr' } },
    { ...base, id: 'b', type: 'noteAdded', note: { id: 'n', schemaVersion: 2, deckId: 'words', targetText: 'der Lehrer', meaning: 'le professeur', tags: [] } },
    { ...base, id: 'c', type: 'cardAdded', card: { id: 'c', schemaVersion: 2, noteId: 'n', type } },
  ])
  const button = (text: string) => [...container.querySelectorAll('button')].find(item => item.textContent?.trim() === text)!
  await vi.waitFor(() => expect(button('Start session').disabled).toBe(false))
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
  const base = { schemaVersion: 1 as const, timestamp: '2025-01-01T00:00:00.000Z' }
  for (const [id, baseLanguageCode, meaning, type] of [
    ['1', 'fr', 'le professeur', 'recognition'],
    ['2', 'en', 'the teacher', 'production'],
  ] as const) {
    await storage.appendEvents([
      { ...base, id: id + 'a', type: 'deckChanged', deck: { id, name: id, schemaVersion: 2, targetLanguageCode: 'de', baseLanguageCode } },
      { ...base, id: id + 'b', type: 'noteAdded', note: { id, schemaVersion: 2, deckId: id, targetText: 'der Lehrer', meaning, tags: [] } },
      { ...base, id: id + 'c', type: 'cardAdded', card: { id, schemaVersion: 2, noteId: id, type } },
    ])
  }
  vi.spyOn(Math, 'random').mockReturnValue(0.9)
  const button = (text: string) => [...container.querySelectorAll('button')].find(item => item.textContent?.trim() === text)!
  await vi.waitFor(() => expect(button('Start session').disabled).toBe(false))
  button('Start session').click()
  await vi.waitFor(() => expect(container.textContent).toContain('German → French'))
  button('Reveal answer').click()
  await nextTick()
  expect(container.textContent).toContain('le professeur')
  button('Good').click()
  await vi.waitFor(() => expect(container.textContent).toContain('English → German'))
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
    note: { id: 'n', schemaVersion: 2, deckId: 'missing', targetText: 'der Lehrer', meaning: 'le professeur', tags: [] },
  }])
  button('Start session').click()
  await vi.waitFor(() => expect(document.activeElement).toBe(button('Return to Study')))
  expect(container.textContent).toContain('Could not load card languages.')
  expect(container.querySelector('.grades')).toBeNull()
  button('Return to Study').click()
  await vi.waitFor(() => expect(document.activeElement).toBe(button('Start session')))
  expect(await storage.readEvents()).toEqual([])
})
