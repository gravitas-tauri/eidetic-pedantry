import { reactive } from 'vue'
import { registerSW } from 'virtual:pwa-register'
import { reportError } from '../shared/reportError'

export const pwaState = reactive({ updateAvailable: false, updating: false, error: '' })

let updateSW: (() => Promise<void>) | undefined
let activated = false
let timeout: ReturnType<typeof setTimeout> | undefined

function watchForUpdates(registration: ServiceWorkerRegistration) {
  let checking = false
  document.addEventListener('visibilitychange', async () => {
    if (document.hidden || !navigator.onLine || checking || pwaState.updateAvailable) return
    checking = true
    try {
      await registration.update()
    } catch (error) {
      // Connectivity can disappear even while the browser reports online.
      reportError('Check for app update', error)
    } finally {
      checking = false
    }
  })
}

function onActivated() {
  activated = true
  if (pwaState.updating) {
    clearTimeout(timeout)
    window.location.reload()
  }
}

export function registerPwa() {
  updateSW = registerSW({
    immediate: true,
    onRegisteredSW(_, registration) {
      if (registration) watchForUpdates(registration)
    },
    onNeedRefresh() {
      if (pwaState.updateAvailable) return
      pwaState.updateAvailable = true
      // A different window can activate the worker while this one has a draft.
      navigator.serviceWorker.addEventListener('controllerchange', onActivated, { once: true })
    },
    // Handle controller changes ourselves, including updates from other windows.
    onNeedReload() {},
    onRegisterError(error) {
      reportError('Register service worker', error)
      pwaState.error = 'Offline support could not be registered. Reload to try again.'
    },
  })
}

function updateFailed(error: unknown) {
  reportError('Install app update', error)
  pwaState.updating = false
  pwaState.error = 'The update could not be installed. Please try again.'
}

export async function reloadForUpdate() {
  if (!updateSW || !pwaState.updateAvailable || pwaState.updating) return
  pwaState.error = ''
  pwaState.updating = true
  if (activated) {
    window.location.reload()
    return
  }

  // The helper sends a message and resolves before the worker takes control.
  const attempt = setTimeout(() => updateFailed(new Error('Activation timed out')), 15_000)
  timeout = attempt
  try {
    await updateSW()
  } catch (error) {
    if (timeout !== attempt || activated) return
    clearTimeout(attempt)
    updateFailed(error)
  }
}
