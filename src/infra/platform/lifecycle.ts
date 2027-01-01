import type { Lifecycle } from '../../core/ports/Lifecycle'
import type { Timers } from '../../core/ports/Timers'

export const browserLifecycle: Lifecycle = {
  onResume(listener) {
    const shown = () => { if (!document.hidden) listener() }
    document.addEventListener('visibilitychange', shown)
    window.addEventListener('online', listener)
    return () => {
      document.removeEventListener('visibilitychange', shown)
      window.removeEventListener('online', listener)
    }
  },
}

export const browserTimers: Timers = {
  after(milliseconds, action) {
    const timer = setTimeout(action, milliseconds)
    return () => clearTimeout(timer)
  },
}
