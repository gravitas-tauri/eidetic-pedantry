// @vitest-environment jsdom
import { makeDeckEvent, makeLexeme } from './fixtures'
import { defaultPreferences } from '../src/core/preferences'
import { afterEach, expect, it, vi } from 'vitest'
import { createApp, h, shallowRef } from 'vue'
import { RouterView } from 'vue-router'
import type { Event } from '../src/core/events'
import { servicesKey } from '../src/app/providers'
import { router } from '../src/app/router'
import { writeJsonBackup } from '../src/infra/importExport/json'
import { createMemoryStorage } from '../src/infra/storage/memory'
import { backupEvents, deck, noteWithCard, review, scheduler, withSharedCard } from './restore-fixtures'

let cleanup: (() => void) | undefined
afterEach(() => {
  cleanup?.()
  cleanup = undefined
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

async function setup(local: Event[] = [], settings = {}) {
  const storage = createMemoryStorage(scheduler)
  if (local.length) await storage.appendEvents(local)
  if (Object.keys(settings).length) await storage.writeSettings(settings)
  const services = { scheduler, storage, clock: { now: () => '2026-01-02T12:00:00.000Z' }, ids: { generate: () => 'id' } }
  await router.push('/data/restore')
  const container = document.createElement('div')
  document.body.append(container)
  const app = createApp({ render: () => h(RouterView) }).use(router)
  app.provide(servicesKey, shallowRef(services))
  app.mount(container)
  cleanup = () => { app.unmount(); container.remove() }
  return { container, storage, unmount: () => { cleanup?.(); cleanup = undefined } }
}

function select(container: HTMLElement, contents: string | (() => Promise<ArrayBuffer>), name = 'eidetic-pedantry-backup-2026-12-01.json') {
  const input = container.querySelector<HTMLInputElement>('input[type=file]')!
  const arrayBuffer = typeof contents === 'string' ? async () => new TextEncoder().encode(contents).buffer : contents
  Object.defineProperty(input, 'files', { configurable: true, value: [{ name, arrayBuffer }] })
  input.dispatchEvent(new Event('change', { bubbles: true }))
}

const button = (container: HTMLElement, label: string) =>
  [...container.querySelectorAll<HTMLButtonElement>('dialog button')].find(element => element.textContent!.trim().startsWith(label))
const text = (container: HTMLElement) => container.textContent!.replace(/\s+/g, ' ')
const localNotes = [deck('d-deck', 0), ...noteWithCard('d0', 10), ...noteWithCard('d1', 11), ...noteWithCard('d2', 12)]
const backupFile = writeJsonBackup(backupEvents(5), { theme: 'light', goal: 20, language: 'fr' })

it('previews, restores once and reports the result (J1, E10)', async () => {
  const { container, storage } = await setup(localNotes, { theme: 'dark' })
  expect(text(container)).toContain('It preserves your history and asks you to resolve conflicting settings.')
  expect(container.querySelector('dialog label')!.textContent).toContain('Choose backup file')
  select(container, backupFile)
  await vi.waitFor(() => expect(text(container)).toContain('eidetic-pedantry-backup-2026-12-01.json · 16 events · 16 to add · 0 already on this device'))
  expect(text(container)).toContain('Notes on this device: 3 now, 8 after restoring')
  expect(text(container)).toContain('Settings: 2 to add · 1 kept as set on this device')
  expect(document.activeElement!.textContent).toContain('16 to add')
  expect(await storage.readNotes()).toHaveLength(3)
  const restore = vi.spyOn(storage, 'restoreBackup')
  const action = button(container, 'Restore 16 events')!
  action.click()
  action.click()
  await vi.waitFor(() => expect(text(container)).toContain('Backup restored · 16 events added · 2 settings added · 8 notes on this device'))
  expect(restore).toHaveBeenCalledTimes(1)
  expect(document.activeElement!.textContent).toContain('Backup restored')
  expect(container.querySelector('a[href$="/library"]')).not.toBeNull()
  expect(await storage.readNotes()).toHaveLength(8)
  expect(await storage.readSettings()).toEqual({ theme: 'dark', goal: 20, language: 'fr' })
})

it('previews and restores a saved lexeme when nothing else needs restoring', async () => {
  const { container, storage } = await setup()
  const saved = { lexeme: makeLexeme(), version: '2026-10-01', inLexicon: true }
  select(container, writeJsonBackup([], {}, undefined, [saved]))

  await vi.waitFor(() => expect(text(container)).toContain('1 saved lexeme to restore.'))
  expect(document.activeElement?.textContent).toContain('1 saved lexeme to restore.')
  expect(storage.readImportLexicon().saved.size).toBe(0)
  const action = button(container, 'Restore 1 saved lexeme')!
  expect(action.disabled).toBe(false)
  action.click()

  await vi.waitFor(() => expect(text(container)).toContain('Backup restored · 0 events added · 0 settings added · 1 saved lexeme restored'))
  expect(document.activeElement?.textContent).toContain('1 saved lexeme restored')
  expect(storage.readImportLexicon().saved.get(saved.lexeme.id)).toEqual(saved)
})

it('ignores a dismissed picker (E1)', async () => {
  const { container, storage } = await setup()
  const read = vi.spyOn(storage, 'readEvents')
  const input = container.querySelector<HTMLInputElement>('input[type=file]')!
  Object.defineProperty(input, 'files', { configurable: true, value: [] })
  input.dispatchEvent(new Event('change', { bubbles: true }))
  await Promise.resolve()
  expect(read).not.toHaveBeenCalled()
  expect(container.querySelector('[role=alert]')).toBeNull()
})

it('reports a file that cannot be read and offers another choice (E2)', async () => {
  const { container, storage } = await setup()
  select(container, () => Promise.reject(new Error('gone')))
  await vi.waitFor(() => expect(text(container)).toContain('Could not read this file. Choose it again or choose another file.'))
  expect(document.activeElement!.textContent).toContain('Could not read')
  expect(container.querySelector('input[type=file]')).not.toBeNull()
  expect(await storage.readEvents()).toEqual([])
})

it('explains a file that is not a backup (E3)', async () => {
  const { container } = await setup()
  select(container, '{"not":"a backup"')
  await vi.waitFor(() => expect(text(container)).toContain('This file is not a backup this app can restore.The file is not valid JSON.'))
  expect(button(container, 'Copy details')).toBeUndefined()
  expect(document.activeElement!.textContent).toContain('not a backup')
  select(container, '{"version":3,"events":[],"settings":{}}')
  await vi.waitFor(() => expect(text(container)).toContain('Backup version 3 is not supported.'))
  select(container, async () => new Uint8Array([0x7b, 0xff, 0x7d]).buffer)
  await vi.waitFor(() => expect(text(container)).toContain('The file is not valid JSON.'))
})

it('locates a backup that cannot be rebuilt, reports it without content and copies details (E4)', async () => {
  const error = vi.spyOn(console, 'error').mockImplementation(() => {})
  const writeText = vi.fn().mockResolvedValue(undefined)
  vi.stubGlobal('navigator', { clipboard: { writeText } })
  const { container, storage } = await setup()
  select(container, writeJsonBackup([...backupEvents(1), review('orphan-review', 'missing', 40)], {}))
  await vi.waitFor(() => expect(text(container)).toContain('This backup cannot be restored because its history is inconsistent.'))
  expect(text(container)).toMatch(/In the backup, event 5 of 5 \(review, .+, ID orph…\): reviews a card that does not exist\./)
  expect(document.activeElement!.textContent).toContain('inconsistent')
  expect(JSON.stringify(error.mock.calls)).not.toContain('orphan')
  expect(JSON.stringify(error.mock.calls)).toContain('reviewMissingCard')
  button(container, 'Copy details')!.click()
  await vi.waitFor(() => expect(text(container)).toContain('Details copied.'))
  expect(writeText.mock.calls[0]![0]).toContain('ID orphan-review')
  expect(await storage.readEvents()).toEqual([])
})

it('locates a review the scheduler rejects instead of offering a retry (E4)', async () => {
  vi.spyOn(scheduler, 'review').mockImplementationOnce(() => { throw new Error('Rejected') })
  vi.spyOn(console, 'error').mockImplementation(() => {})
  const { container, storage } = await setup()
  select(container, writeJsonBackup(backupEvents(1), {}))
  await vi.waitFor(() => expect(text(container)).toContain('This backup cannot be restored because its history is inconsistent.'))
  expect(text(container)).toMatch(/In the backup, event 4 of 4 \(review, .+\): is a review the scheduler cannot apply\./)
  expect(text(container)).not.toContain('Please try again')
  expect(await storage.readEvents()).toEqual([])
})

it('shows a copy failure without losing the report', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => {})
  vi.stubGlobal('navigator', { clipboard: { writeText: vi.fn().mockRejectedValue(new Error('denied')) } })
  const { container } = await setup()
  select(container, writeJsonBackup([review('orphan-review', 'missing', 40)], {}))
  await vi.waitFor(() => expect(button(container, 'Copy details')).toBeDefined())
  button(container, 'Copy details')!.click()
  await vi.waitFor(() => expect(text(container)).toContain('Could not copy. Select the full details below and copy them.'))
  expect(text(container)).toContain('reviews a card that does not exist')
  const details = container.querySelector('textarea')!
  expect(details.readOnly).toBe(true)
  expect(details.value).toContain('ID orphan-review')
  expect(details.value).toContain('This backup cannot be restored because its history is inconsistent.')
  expect(document.activeElement).toBe(details)
  expect([details.selectionStart, details.selectionEnd]).toEqual([0, details.value.length])
})

it('shows the full details when there is no clipboard API', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => {})
  vi.stubGlobal('navigator', {})
  const { container } = await setup()
  select(container, writeJsonBackup([review('orphan-review', 'missing', 40)], {}))
  await vi.waitFor(() => expect(button(container, 'Copy details')).toBeDefined())
  button(container, 'Copy details')!.click()
  await vi.waitFor(() => expect(document.activeElement).toBe(container.querySelector('textarea')))
  expect(container.querySelector('textarea')!.value).toContain('ID orphan-review')
})

it('refuses a conflicting backup and writes none of its events (E5)', async () => {
  const backup = backupEvents(2)
  const changed = structuredClone(backup.slice(0, 2))
  if (changed[1]!.type === 'noteAdded') changed[1]!.note.targetText = 'changed'
  const { container, storage } = await setup(changed)
  const error = vi.spyOn(console, 'error')
  select(container, writeJsonBackup(backup, { goal: 1 }))
  await vi.waitFor(() => expect(text(container)).toContain('This backup conflicts with data on this device.'))
  expect(text(container)).toMatch(/Event ID b0-a… is event 2 of 7 in the backup \(note added, .+\) and event 2 of 2 on this device/)
  expect(error).not.toHaveBeenCalled()
  expect(await storage.readEvents()).toEqual(changed)
  expect(await storage.readSettings()).toEqual({})
})

it('refuses a backup that cannot be combined (E6)', async () => {
  const { container, storage } = await setup(withSharedCard('d', 2))
  select(container, writeJsonBackup(withSharedCard('b', 3), {}))
  await vi.waitFor(() => expect(text(container)).toContain('This backup cannot be combined with the data on this device.'))
  expect(text(container)).toContain('uses a card ID already used in the combined history.')
  expect(await storage.readEvents()).toHaveLength(3)
})

it('counts the events in the file apart from those that separate decks', async () => {
  const { container, storage } = await setup([deck('d-deck', 0, 'fr')])
  select(container, writeJsonBackup([deck('b-deck', 1, 'de')], {}))
  await vi.waitFor(() => expect(button(container, 'Restore 3 events')).toBeDefined())
  expect(text(container)).toContain('1 event · 3 to add · 0 already on this device')
  button(container, 'Restore 3 events')!.click()
  await vi.waitFor(() => expect(text(container)).toContain('Backup restored'))
  expect((await storage.readLibrary()).decks.map(item => item.name)).toEqual(['Default', 'German'])
})

it('finds nothing to restore the second time (E7)', async () => {
  const { container, storage } = await setup()
  select(container, backupFile)
  await vi.waitFor(() => expect(button(container, 'Restore')).toBeDefined())
  button(container, 'Restore')!.click()
  await vi.waitFor(() => expect(text(container)).toContain('Backup restored'))
  await router.push('/')
  await router.push('/data/restore')
  await vi.waitFor(() => expect(container.querySelector('input[type=file]')).not.toBeNull())
  const restore = vi.spyOn(storage, 'restoreBackup')
  select(container, backupFile)
  await vi.waitFor(() => expect(text(container)).toContain('Everything in this backup is already on this device. Nothing needs restoring.'))
  expect(restore).not.toHaveBeenCalled()
  expect(text(container)).toContain('Choose another file')
})

it('offers settings alone', async () => {
  const events = backupEvents(1)
  const { container } = await setup(events)
  select(container, writeJsonBackup(events, { goal: 3 }))
  await vi.waitFor(() => expect(button(container, 'Restore 1 setting')).toBeDefined())
})

it('keeps the preview after a failed write and succeeds on retry (E8)', async () => {
  const error = vi.spyOn(console, 'error').mockImplementation(() => {})
  const { container, storage } = await setup()
  vi.spyOn(storage, 'restoreBackup').mockRejectedValueOnce(new Error('private quota'))
  select(container, backupFile)
  await vi.waitFor(() => expect(button(container, 'Restore')).toBeDefined())
  button(container, 'Restore')!.click()
  await vi.waitFor(() => expect(text(container)).toContain('Could not restore the backup. Nothing was changed. Please try again.'))
  expect(JSON.stringify(error.mock.calls)).not.toContain('private')
  expect(error).toHaveBeenCalled()
  expect(await storage.readEvents()).toEqual([])
  expect(button(container, 'Restore 16 events')!.disabled).toBe(false)
  button(container, 'Restore')!.click()
  await vi.waitFor(() => expect(text(container)).toContain('Backup restored'))
})

it('shows a new preview when another window wrote since the preview (E9)', async () => {
  const { container, storage } = await setup()
  select(container, backupFile)
  await vi.waitFor(() => expect(button(container, 'Restore 16 events')).toBeDefined())
  await storage.appendEvents(backupEvents(5).slice(0, 4))
  button(container, 'Restore')!.click()
  await vi.waitFor(() => expect(text(container)).toContain('Data on this device changed while you were deciding. Check the new numbers and restore again.'))
  expect(text(container)).toContain('12 to add · 4 already on this device')
  expect(await storage.readEvents()).toHaveLength(4)
  button(container, 'Restore 12 events')!.click()
  await vi.waitFor(() => expect(text(container)).toContain('Backup restored · 12 events added'))
})

it('leads to E5 when another window wrote a conflicting event', async () => {
  const { container, storage } = await setup()
  select(container, backupFile)
  await vi.waitFor(() => expect(button(container, 'Restore')).toBeDefined())
  const changed = structuredClone(backupEvents(5)[0]!)
  if (changed.type === 'deckChanged') changed.deck.name = 'Other'
  await storage.appendEvent(changed)
  button(container, 'Restore')!.click()
  await vi.waitFor(() => expect(text(container)).toContain('This backup conflicts with data on this device.'))
})

it('returns to the file choice from the preview', async () => {
  const { container } = await setup()
  select(container, backupFile)
  await vi.waitFor(() => expect(button(container, 'Choose another file')).toBeDefined())
  button(container, 'Choose another file')!.click()
  await vi.waitFor(() => expect(document.activeElement).toBe(container.querySelector('input[type=file]')))
})

it('blocks in-app navigation only while writing', async () => {
  const { container, storage } = await setup()
  let finish!: () => void
  vi.spyOn(storage, 'restoreBackup').mockReturnValueOnce(new Promise(resolve => { finish = resolve }))
  select(container, backupFile)
  await vi.waitFor(() => expect(button(container, 'Restore')).toBeDefined())
  button(container, 'Restore')!.click()
  await vi.waitFor(() => expect(text(container)).toContain('Restoring…'))
  expect(button(container, 'Choose another file')!.disabled).toBe(true)
  expect(button(container, 'Close')!.disabled).toBe(true)
  container.querySelector('dialog')!.dispatchEvent(new Event('cancel'))
  await router.push('/')
  expect(router.currentRoute.value.name).toBe('restore')
  finish()
  await vi.waitFor(() => expect(text(container)).toContain('Backup restored'))
  await router.push('/')
  expect(router.currentRoute.value.name).toBe('study')
})

it('ignores a check that completes after leaving (E11)', async () => {
  const error = vi.spyOn(console, 'error')
  const { container, storage, unmount } = await setup()
  let finish!: (events: Event[]) => void
  const write = vi.spyOn(storage, 'restoreBackup')
  vi.spyOn(storage, 'readEvents').mockReturnValueOnce(new Promise(resolve => { finish = resolve }))
  select(container, backupFile)
  await vi.waitFor(() => expect(text(container)).toContain('Checking backup…'))
  unmount()
  finish([])
  await new Promise(resolve => setTimeout(resolve))
  expect(error).not.toHaveBeenCalled()
  expect(write).not.toHaveBeenCalled()
})

it('previews and restores settings history alone without applying the archived choice', async () => {
  const { container, storage } = await setup([], { theme: 'dark' })
  const before = await storage.readSettingsHistory()
  const history = { version: 1, records: [
    { id: 'choice', kind: 'entry', timestamp: '2026-01-02T00:00:00.000Z', data: { theme: 'light' } },
  ] } as const
  select(container, writeJsonBackup([], {}, history))
  await vi.waitFor(() => expect(document.activeElement!.textContent).toContain('1 settings history record to add'))
  button(container, 'Restore 1 settings history record')!.click()
  await vi.waitFor(() => expect(document.activeElement!.textContent).toContain('1 settings history record added'))
  expect(await storage.readSettings()).toEqual({ theme: 'dark' })
  expect(await storage.readSettingsHistory()).toEqual({ version: 1, records: [...before.records, ...history.records] })
})

it('requires a complete session choice before confirming and records the decision', async () => {
  const { container, storage } = await setup([], { studySession: { size: 12, minimumNew: 2 } })
  select(container, writeJsonBackup([], { studySession: { size: 20, minimumNew: 4 } }))
  await vi.waitFor(() => expect(container.querySelectorAll('input[type=radio]')).toHaveLength(2))
  expect(text(container)).toContain('Time unknown')
  expect(text(container)).toContain('minimum new cards: 4')
  expect(text(container)).toContain('minimum new cards: 2')
  const action = button(container, 'Restore 1 settings history record')!
  expect(action.disabled).toBe(true)
  container.querySelector<HTMLInputElement>('input[type=radio]')!.click()
  await vi.waitFor(() => expect(action.disabled).toBe(false))
  action.click()
  await vi.waitFor(() => expect(document.activeElement!.textContent).toContain('Backup restored'))
  expect((await storage.readSettings()).studySession).toEqual({ size: 20, minimumNew: 4 })
  expect((await storage.readSettingsHistory()).records.some(record => record.kind === 'decision')).toBe(true)
})

it('applies the restored theme immediately', async () => {
  const { container } = await setup()
  const previous = document.documentElement.dataset.theme
  try {
    document.documentElement.dataset.theme = 'light'
    const preferences = { ...defaultPreferences(), theme: 'dark' }
    select(container, writeJsonBackup([], { preferences }))
    await vi.waitFor(() => expect(button(container, 'Restore 1 setting')).toBeDefined())
    button(container, 'Restore 1 setting')!.click()
    await vi.waitFor(() => expect(text(container)).toContain('Backup restored'))
    expect(document.documentElement.dataset.theme).toBe('dark')
    await router.push('/')
    expect(document.documentElement.dataset.theme).toBe('dark')
  } finally {
    if (previous === undefined) delete document.documentElement.dataset.theme
    else document.documentElement.dataset.theme = previous
  }
})

it('refreshes both preference rows after restoring', async () => {
  const { container } = await setup()
  select(container, writeJsonBackup([], { preferences: defaultPreferences(), studySession: { size: 12, minimumNew: 2 } }))
  await vi.waitFor(() => expect(button(container, 'Restore 2 settings')).toBeDefined())
  button(container, 'Restore 2 settings')!.click()
  await vi.waitFor(() => expect(text(container)).toContain('Backup restored'))
  button(container, 'Close')!.click()
  await vi.waitFor(() => expect(router.currentRoute.value.name).toBe('data'))
  expect(container.querySelector('[data-dialog=theme]')?.textContent).toContain('Light')
  expect(container.querySelector('[data-dialog=session-defaults]')?.textContent).toContain('12')
  expect(container.querySelector('form')).toBeNull()
  await router.push('/')
  expect(document.documentElement.dataset.theme).toBe('light')
})

it('keeps a successful restore distinct from a failed settings refresh and allows retry', async () => {
  const { container, storage } = await setup()
  const error = vi.spyOn(console, 'error').mockImplementation(() => {})
  select(container, writeJsonBackup([], { studySession: { size: 12, minimumNew: 2 } }))
  await vi.waitFor(() => expect(button(container, 'Restore 1 setting')).toBeDefined())
  vi.spyOn(storage, 'readSettings').mockRejectedValueOnce(new Error('private'))
  button(container, 'Restore 1 setting')!.click()
  await vi.waitFor(() => expect(text(container)).toContain('Backup restored'))
  expect(text(container)).toContain('Could not refresh settings')
  expect(JSON.stringify(error.mock.calls)).not.toContain('private')
  button(container, 'Close')!.click()
  await vi.waitFor(() => expect(router.currentRoute.value.name).toBe('data'))
  expect(container.querySelector('form')).toBeNull()
  container.querySelector<HTMLButtonElement>('[role=alert] button')!.click()
  await vi.waitFor(() => expect(container.querySelector('[data-dialog=session-defaults]')?.textContent).toContain('12'))
})

it('shows setting additions alongside history when the restore button counts events', async () => {
  const { container } = await setup()
  const events = backupEvents(1)
  select(container, writeJsonBackup(events, { studySession: { size: 12, minimumNew: 2 } }))
  await vi.waitFor(() => expect(button(container, `Restore ${events.length} events`)).toBeDefined())
  expect(text(container)).toContain('1 settings history record to add')
  expect(text(container)).toContain('Settings: 1 to add')
})

it('previews deck deletion and name reuse even when the live count stays the same', async () => {
  const original = makeDeckEvent({ id: 'travel', name: 'Travel' }, 'create')
  const { container, storage } = await setup([original])
  select(container, writeJsonBackup([
    original,
    { type: 'deckDeleted', id: 'delete', deckId: 'travel', timestamp: '2026-01-01T00:00:00.000Z', schemaVersion: 1 },
    makeDeckEvent({ id: 'replacement', name: 'Travel' }, 'replace', '2026-01-02T00:00:00.000Z'),
  ], {}))
  await vi.waitFor(() => expect(document.activeElement!.textContent).toContain('1 deck deletion to add to history'))
  expect(text(container)).toContain('Decks on this device: 1 now, 1 after restoring')
  expect(await storage.readEvents()).toEqual([original])
})
