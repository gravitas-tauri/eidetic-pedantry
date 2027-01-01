// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest'
import { browserLifecycle } from '../src/infra/platform/lifecycle'

afterEach(() => { vi.restoreAllMocks() })

it('reports each return to the foreground and regained connection until stopped', () => {
  const hidden = vi.spyOn(document, 'hidden', 'get').mockReturnValue(true)
  const listener = vi.fn()
  const stop = browserLifecycle.onResume(listener)
  document.dispatchEvent(new Event('visibilitychange'))
  expect(listener).not.toHaveBeenCalled()
  hidden.mockReturnValue(false)
  document.dispatchEvent(new Event('visibilitychange'))
  expect(listener).toHaveBeenCalledTimes(1)
  window.dispatchEvent(new Event('online'))
  expect(listener).toHaveBeenCalledTimes(2)
  stop()
  document.dispatchEvent(new Event('visibilitychange'))
  window.dispatchEvent(new Event('online'))
  expect(listener).toHaveBeenCalledTimes(2)
})
