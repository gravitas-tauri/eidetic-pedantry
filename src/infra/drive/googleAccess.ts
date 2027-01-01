import type { Clock } from '../../core/ports/Clock'
import type { AccessResult, SyncAccess } from '../../core/ports/SyncAccess'
import { loadGoogleIdentity, type GoogleOauth, type TokenResponse } from './googleIdentity'

const scope = 'https://www.googleapis.com/auth/drive.appdata'
const accountUrl = 'https://www.googleapis.com/drive/v3/about?fields=user(permissionId)'
const verifyTimeout = 20_000

interface Options {
  /** Public OAuth client ID of the main app. */
  clientId: string
  clock: Clock
  fetch: typeof fetch
  load?: () => Promise<GoogleOauth>
}

export interface GoogleAccess extends SyncAccess {
  /** The token for Drive requests on behalf of this account. Undefined whenever `hasAccess` is false. Never store or log it. */
  tokenFor(accountId: string): string | undefined
  /** Call when Drive rejects this token. Newer access is unaffected. */
  discard(token: string): void
}

export function createGoogleAccess({ clientId, clock, fetch, load = loadGoogleIdentity }: Options): GoogleAccess {
  let oauth: GoogleOauth | undefined
  let loading: Promise<boolean> | undefined
  let access: { token: string; accountId: string; expires: number } | undefined
  let abandon: (() => void) | undefined
  const now = () => Date.parse(clock.now())

  async function loadOnce() {
    try {
      oauth = await load()
      return true
    } catch {
      return false
    } finally {
      loading = undefined
    }
  }

  /** Drive's ID for the person. It needs no permission beyond the app's own folder. */
  async function verifyAccount(token: string): Promise<AccessResult> {
    try {
      const response = await fetch(accountUrl, {
        cache: 'no-store', headers: { Authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(verifyTimeout),
      })
      if (!response.ok) return { kind: response.status >= 500 || response.status === 429 ? 'unavailable' : 'unverified' }
      const body = await response.json() as { user?: { permissionId?: unknown } } | null
      const accountId = body?.user?.permissionId
      return typeof accountId === 'string' && accountId.trim() ? { kind: 'granted', accountId } : { kind: 'unverified' }
    } catch {
      return { kind: 'unavailable' }
    }
  }

  function tokenFor(accountId: string) {
    if (access && now() >= access.expires) access = undefined
    return access?.accountId === accountId ? access.token : undefined
  }

  return {
    async prepare() {
      if (oauth) return true
      loading ??= loadOnce()
      return loading
    },
    request({ chooseAccount }) {
      if (!oauth) return Promise.resolve({ kind: 'notReady' })
      const google = oauth
      abandon?.()
      return new Promise<AccessResult>(resolve => {
        let settled = false
        const finish = (result: AccessResult) => {
          if (settled) return
          settled = true
          abandon = undefined
          resolve(result)
        }
        abandon = () => finish({ kind: 'cancelled' })

        async function receive(response: TokenResponse) {
          if (settled) return
          const { access_token: token, error } = response
          const lifetime = Number(response.expires_in) * 1000
          if (error) return finish({ kind: error === 'access_denied' ? 'refused' : 'unavailable' })
          if (!response.scope?.split(' ').includes(scope)) return finish({ kind: 'refused' })
          if (!token || !(lifetime > 0)) return finish({ kind: 'unavailable' })
          const expires = now() + lifetime
          const result = await verifyAccount(token)
          if (settled) return
          if (result.kind === 'granted') access = { token, accountId: result.accountId, expires }
          finish(result)
        }

        try {
          google.initTokenClient({
            client_id: clientId, scope, include_granted_scopes: false,
            callback: response => { void receive(response) },
            error_callback: ({ type }) => finish({
              kind: type === 'popup_closed' ? 'cancelled' : type === 'popup_failed_to_open' ? 'blocked' : 'unavailable',
            }),
          }).requestAccessToken({ prompt: chooseAccount ? 'select_account' : '' })
        } catch {
          finish({ kind: 'unavailable' })
        }
      })
    },
    hasAccess: accountId => tokenFor(accountId) !== undefined,
    tokenFor,
    discard(token) {
      if (access?.token === token) access = undefined
    },
    forget() {
      access = undefined
      abandon?.()
    },
  }
}
