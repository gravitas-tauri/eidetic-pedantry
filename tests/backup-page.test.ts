// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest'
import { createApp, h, shallowRef } from 'vue'
import { RouterView } from 'vue-router'
import { servicesKey } from '../src/app/providers'
import { router } from '../src/app/router'
import { createFsrsScheduler } from '../src/infra/scheduler/fsrs'
import { createMemoryStorage } from '../src/infra/storage/memory'
import { deliverFile } from '../src/infra/platform/fileSink'

let cleanup: (() => void) | undefined
afterEach(() => {
  cleanup?.()
  cleanup = undefined
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

function platform(standalone: boolean, supported: boolean) {
  const share = vi.fn().mockResolvedValue(undefined)
  vi.stubGlobal('matchMedia', () => ({ matches: standalone }))
  vi.stubGlobal('navigator', { share, canShare: () => supported })
  return share
}

async function setup(empty = false, fail = false, pending?: Promise<[]>) {
  const scheduler = createFsrsScheduler()
  const storage = createMemoryStorage(scheduler)
  if (!empty) await storage.writeSettings({ theme: 'dark' })
  const read = vi.spyOn(storage, 'readEvents')
  if (fail) read.mockRejectedValueOnce(new Error('private'))
  if (pending) read.mockReturnValueOnce(pending)
  const readSettings = vi.spyOn(storage, 'readSettingsSnapshot')
  const write = vi.spyOn(storage, 'writeSettings')
  const append = vi.spyOn(storage, 'appendEvents')
  const services = { scheduler, storage, clock: { now: () => '2026-01-02T12:00:00.000Z' }, ids: { generate: () => 'id' } }
  await router.push('/data/backup')
  const container = document.createElement('div')
  document.body.append(container)
  const app = createApp({ render: () => h(RouterView) }).use(router)
  app.provide(servicesKey, shallowRef(services))
  app.mount(container)
  cleanup = () => {
    app.unmount()
    container.remove()
    expect(write).not.toHaveBeenCalled()
    expect(append).not.toHaveBeenCalled()
  }
  const dialog = container.querySelector('dialog')!
  const button = dialog.querySelector('button')!
  const status = dialog.querySelector('[role=status]')!
  if (!pending) await vi.waitFor(() => expect(status.textContent).not.toContain('Preparing'))
  return { button, status, read, readSettings }
}

it('disables saving with no events or settings', async () => {
  const { button, status } = await setup(true)
  expect(button.disabled).toBe(true)
  expect(status.textContent).toContain('Nothing to back up')
})

it('retries a failed read without exposing contents', async () => {
  const error = vi.spyOn(console, 'error').mockImplementation(() => {})
  const { button, status, read } = await setup(false, true)
  expect(button.textContent).toBe('Try again')
  expect(JSON.stringify(error.mock.calls)).not.toContain('private')
  button.click()
  await vi.waitFor(() => expect(status.textContent).toContain('Backup ready'))
  expect(read).toHaveBeenCalledTimes(2)
})

it('shares settings alone, ignores double activation and retries the same backup', async () => {
  const error = vi.spyOn(console, 'error').mockImplementation(() => {})
  const share = platform(true, true)
    .mockRejectedValueOnce(new DOMException('dismissed', 'AbortError'))
    .mockRejectedValueOnce(new Error('private'))
  const { button, status, read } = await setup()
  expect(button.textContent).toBe('Save backup')
  button.focus()
  button.click()
  button.click()
  expect(share).toHaveBeenCalledTimes(1)
  await vi.waitFor(() => expect(status.textContent).toBe('Sharing cancelled.'))
  expect(document.activeElement).toBe(button)
  expect(error).not.toHaveBeenCalled()
  button.click()
  await vi.waitFor(() => expect(status.textContent).toContain('Could not hand'))
  button.click()
  await vi.waitFor(() => expect(status.textContent).toContain('Check that'))
  expect(button.disabled).toBe(true)
  expect(document.activeElement).toBe(status)
  expect(read).toHaveBeenCalledTimes(1)
  expect(share).toHaveBeenCalledTimes(3)
  expect(share.mock.calls[0]![0].files[0].type).toBe('application/json')
})

it.each([[false, true], [true, false]])('downloads in standalone=%s with JSON support=%s', async (standalone, supported) => {
  vi.useFakeTimers()
  const share = platform(standalone, supported)
  const revokeObjectURL = vi.fn()
  vi.stubGlobal('URL', { createObjectURL: () => 'blob:backup', revokeObjectURL })
  const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
    expect(this.download).toBe('backup.json')
  })
  const file = { name: 'backup.json', mime: 'application/json', bytes: new Uint8Array() }
  expect(await deliverFile(file)).toBe('sent')
  expect(share).not.toHaveBeenCalled()
  expect(click).toHaveBeenCalledTimes(1)
  click.mockImplementationOnce(() => { throw new Error('refused') })
  await expect(deliverFile(file)).rejects.toThrow('refused')
  expect(document.querySelector('a[download]')).toBeNull()
  vi.runAllTimers()
  expect(revokeObjectURL).toHaveBeenCalledTimes(2)
})

it('stops preparation when the page closes during a read', async () => {
  let finish!: (value: []) => void
  const pending = new Promise<[]>(resolve => { finish = resolve })
  const { readSettings, button } = await setup(false, false, pending)
  expect(button.disabled).toBe(true)
  cleanup?.()
  cleanup = undefined
  finish([])
  await pending
  expect(readSettings).not.toHaveBeenCalled()
})
