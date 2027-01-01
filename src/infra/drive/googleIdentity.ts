export interface TokenResponse {
  access_token?: string
  expires_in?: number | string
  scope?: string
  error?: string
}

/** The parts of Google Identity Services used here. */
export interface GoogleOauth {
  initTokenClient(config: {
    client_id: string
    scope: string
    include_granted_scopes: boolean
    callback: (response: TokenResponse) => void
    error_callback: (error: { type?: string }) => void
  }): { requestAccessToken(options: { prompt: '' | 'select_account' }): void }
}

/** Google does not support hosting a copy of this script. */
const source = 'https://accounts.google.com/gsi/client'

/** Add Google's script to the page. A failed attempt leaves nothing behind, so it can be repeated. */
export function loadGoogleIdentity(): Promise<GoogleOauth> {
  return new Promise((resolve, reject) => {
    const script = document.createElement('script')
    const fail = () => {
      script.remove()
      reject(new Error('Google Identity Services did not load'))
    }
    script.src = source
    script.async = true
    script.onerror = fail
    script.onload = () => {
      const { google } = globalThis as { google?: { accounts?: { oauth2?: GoogleOauth } } }
      const oauth = google?.accounts?.oauth2
      if (oauth) resolve(oauth)
      else fail()
    }
    document.head.append(script)
  })
}
