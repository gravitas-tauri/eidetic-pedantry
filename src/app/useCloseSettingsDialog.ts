import { useRouter } from 'vue-router'

/** Reuse the opening Settings entry. A bookmarked dialog may have no in-app predecessor. */
export function useCloseSettingsDialog() {
  const router = useRouter()
  let closing = false
  return () => {
    // History traversal is asynchronous. A second activation could skip Settings.
    if (closing) return
    closing = true
    const remove = router.afterEach(() => {
      closing = false
      remove()
    })
    const back = router.options.history.state.back
    if (typeof back === 'string' && router.resolve(back).name === 'data') router.back()
    else void router.replace({ name: 'data' })
  }
}
