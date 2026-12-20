import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const { registerSW, updateSW } = vi.hoisted(() => ({
  registerSW: vi.fn(),
  updateSW: vi.fn(),
}))

vi.mock('virtual:pwa-register', () => ({ registerSW }))

vi.mock('../src/shared/reportError', () => ({ reportError: vi.fn() }))

async function start() {
  const app = await import('../src/app/pwa')
  vi.stubGlobal('document', new EventTarget())
  app.registerPwa()
  return { ...app, options: registerSW.mock.calls[0]![0] }
}

describe('PWA updates', () => {
  const reload = vi.fn()

  beforeEach(() => {
    vi.resetModules()
    vi.clearAllMocks()
    vi.useFakeTimers()
    vi.stubGlobal('navigator', { serviceWorker: new EventTarget(), onLine: true })
    vi.stubGlobal('window', { location: { reload } })
    updateSW.mockReset().mockResolvedValue(undefined)
    registerSW.mockReturnValue(updateSW)
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
  })

  it('waits for consent and takeover, ignoring duplicate clicks', async () => {
    const { options, pwaState, reloadForUpdate } = await start()
    expect(options.immediate).toBe(true)
    options.onNeedRefresh()
    expect(pwaState.updateAvailable).toBe(true)
    expect(updateSW).not.toHaveBeenCalled()
    await reloadForUpdate()
    await reloadForUpdate()
    expect(updateSW).toHaveBeenCalledTimes(1)
    expect(reload).not.toHaveBeenCalled()
    navigator.serviceWorker.dispatchEvent(new Event('controllerchange'))
    expect(reload).toHaveBeenCalledTimes(1)
  })

  it('leaves this window open when another window updates', async () => {
    const { options, reloadForUpdate } = await start()
    options.onNeedRefresh()
    navigator.serviceWorker.dispatchEvent(new Event('controllerchange'))
    options.onNeedReload()
    expect(reload).not.toHaveBeenCalled()
    await reloadForUpdate()
    expect(reload).toHaveBeenCalledTimes(1)
    expect(updateSW).not.toHaveBeenCalled()
  })

  it('retries on return after a failed check without overlapping checks', async () => {
    const { options, pwaState } = await start()
    const update = vi.fn().mockRejectedValueOnce(new Error('offline')).mockResolvedValue(undefined)
    options.onRegisteredSW('sw.js', { update })
    const resume = () => document.dispatchEvent(new Event('visibilitychange'))
    resume()
    resume()
    expect(update).toHaveBeenCalledTimes(1)
    await Promise.resolve()
    resume()
    await Promise.resolve()
    options.onNeedRefresh()
    resume()
    expect(update).toHaveBeenCalledTimes(2)
    expect(pwaState.error).toBe('')
  })

  it('reports registration failure', async () => {
    const { options, pwaState } = await start()
    options.onRegisterError(new Error('registration failed'))
    expect(pwaState.error).toContain('Offline support')
  })

  it('allows retry after rejection or stalled activation', async () => {
    const { options, pwaState, reloadForUpdate } = await start()
    options.onNeedRefresh()
    updateSW.mockRejectedValueOnce(new Error('update failed'))
    await reloadForUpdate()
    expect(pwaState.error).toContain('update could not be installed')
    await reloadForUpdate()
    expect(pwaState.error).toBe('')
    vi.advanceTimersByTime(15_000)
    expect(pwaState.updating).toBe(false)
    expect(pwaState.error).toContain('update could not be installed')
    navigator.serviceWorker.dispatchEvent(new Event('controllerchange'))
    expect(reload).not.toHaveBeenCalled()
  })
})
