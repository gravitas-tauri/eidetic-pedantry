import type { FileSink } from '../../core/ports/FileSink'

export const deliverFile: FileSink = async ({ name, mime, bytes }) => {
  const file = new File([bytes], name, { type: mime })
  const data = { files: [file] }
  if (window.matchMedia?.('(display-mode: standalone)').matches &&
      typeof navigator.share === 'function' && navigator.canShare?.(data)) {
    try {
      await navigator.share(data)
      return 'sent'
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') return 'cancelled'
      throw error
    }
  }

  const link = document.createElement('a')
  const url = URL.createObjectURL(file)
  try {
    link.href = url
    link.download = name
    document.body.append(link)
    link.click()
    return 'sent'
  } finally {
    link.remove()
    // Give the browser time to consume the URL after the click.
    setTimeout(() => URL.revokeObjectURL(url), 60_000)
  }
}
