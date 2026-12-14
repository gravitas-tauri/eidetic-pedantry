import { beforeEach, describe, expect, it, vi } from 'vitest'

const { registerSW, updateSW } = vi.hoisted(() => ({
  registerSW: vi.fn(),
  updateSW: vi.fn(),
}))

vi.mock('virtual:pwa-register', () => ({ registerSW }))

import { pwaState, registerPwa, reloadForUpdate } from '../src/app/pwa'

describe('PWA updates', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    updateSW.mockReset().mockResolvedValue(undefined)
    registerSW.mockReturnValue(updateSW)
    pwaState.updateAvailable = false
    pwaState.error = ''
  })

  it('prompts before applying an available update', async () => {
    registerPwa()
    expect(registerSW).toHaveBeenCalledWith(expect.objectContaining({ immediate: true }))
    registerSW.mock.calls[0]![0].onNeedRefresh()
    expect(pwaState.updateAvailable).toBe(true)
    expect(updateSW).not.toHaveBeenCalled()
    await reloadForUpdate()
    expect(updateSW).toHaveBeenCalledWith(true)
  })

  it('reports registration and update failures', async () => {
    registerPwa()
    registerSW.mock.calls[0]![0].onRegisterError(new Error('registration failed'))
    expect(pwaState.error).toContain('Offline support')
    updateSW.mockRejectedValue(new Error('update failed'))
    await reloadForUpdate()
    expect(pwaState.error).toContain('update could not be installed')
  })
})