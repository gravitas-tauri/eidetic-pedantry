import { reactive } from 'vue'
import { registerSW } from 'virtual:pwa-register'

export const pwaState = reactive({ updateAvailable: false, error: '' })

let updateSW: ((reloadPage?: boolean) => Promise<void>) | undefined

export function registerPwa() {
  updateSW = registerSW({
    immediate: true,
    onNeedRefresh() { pwaState.updateAvailable = true },
    onRegisterError() { pwaState.error = 'Offline support could not be registered.' },
  })
}

export async function reloadForUpdate() {
  try {
    await updateSW?.(true)
  } catch {
    pwaState.error = 'The update could not be installed. Please try again.'
  }
}