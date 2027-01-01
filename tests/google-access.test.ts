// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createGoogleAccess } from '../src/infra/drive/googleAccess'
import { loadGoogleIdentity, type GoogleOauth, type TokenResponse } from '../src/infra/drive/googleIdentity'

const scope = 'https://www.googleapis.com/auth/drive.appdata'
const account = (permissionId: unknown, status = 200) => new Response(JSON.stringify({ user: { permissionId } }), { status })
const granted = (token = 'token-1'): TokenResponse => ({ access_token: token, expires_in: 3600, scope })

function setup() {
  let time = Date.parse('2027-01-01T10:00:00.000Z')
  const requestAccessToken = vi.fn()
  const initTokenClient = vi.fn<GoogleOauth['initTokenClient']>(() => ({ requestAccessToken }))
  const load = vi.fn(async (): Promise<GoogleOauth> => ({ initTokenClient }))
  const fetch = vi.fn<typeof globalThis.fetch>(async () => account('account-a'))
  const access = createGoogleAccess({ clientId: 'client', clock: { now: () => new Date(time).toISOString() }, fetch, load })
  return {
    access, fetch, load, initTokenClient, requestAccessToken,
    advance: (milliseconds: number) => { time += milliseconds },
    /** The configuration of the nth window opened. */
    opened: (index = 0) => initTokenClient.mock.calls[index]![0],
    async connect(token?: string) {
      await access.prepare()
      const result = access.request({ chooseAccount: true })
      initTokenClient.mock.lastCall![0].callback(granted(token))
      return result
    },
  }
}

describe('Google access', () => {
  it('contacts nothing until prepared and loads once', async () => {
    const { access, load, fetch, initTokenClient } = setup()
    expect(access.hasAccess('account-a')).toBe(false)
    expect(await access.request({ chooseAccount: true })).toEqual({ kind: 'notReady' })
    expect(load).not.toHaveBeenCalled()

    expect(await Promise.all([access.prepare(), access.prepare()])).toEqual([true, true])
    expect(await access.prepare()).toBe(true)
    expect(load).toHaveBeenCalledTimes(1)
    expect(initTokenClient).not.toHaveBeenCalled()
    expect(fetch).not.toHaveBeenCalled()
  })

  it('can prepare again after a failed load', async () => {
    const { access, load } = setup()
    load.mockRejectedValueOnce(new Error('offline'))
    expect(await access.prepare()).toBe(false)
    expect(await access.prepare()).toBe(true)
  })

  it('opens the window synchronously with only the app folder scope, then verifies the account', async () => {
    const { access, fetch, opened, requestAccessToken } = setup()
    await access.prepare()
    const result = access.request({ chooseAccount: true })
    expect(requestAccessToken).toHaveBeenCalledExactlyOnceWith({ prompt: 'select_account' })
    expect(opened()).toMatchObject({ client_id: 'client', scope, include_granted_scopes: false })
    expect(access.hasAccess('account-a')).toBe(false)

    opened().callback(granted())
    expect(await result).toEqual({ kind: 'granted', accountId: 'account-a' })
    expect(fetch).toHaveBeenCalledTimes(1)
    const [url, init] = fetch.mock.calls[0]!
    expect(url).toBe('https://www.googleapis.com/drive/v3/about?fields=user(permissionId)')
    expect(init).toMatchObject({ cache: 'no-store', headers: { Authorization: 'Bearer token-1' } })
    expect(access.tokenFor('account-a')).toBe('token-1')
    expect(access.tokenFor('account-b')).toBeUndefined()

    void access.request({ chooseAccount: false })
    expect(requestAccessToken).toHaveBeenLastCalledWith({ prompt: '' })
  })

  it.each([
    ['popup_closed', 'cancelled'], ['popup_failed_to_open', 'blocked'], ['unknown', 'unavailable'],
  ])('reports %s as %s and keeps earlier access', async (type, kind) => {
    const { access, connect, opened } = setup()
    await connect()
    const result = access.request({ chooseAccount: false })
    opened(1).error_callback({ type })
    expect(await result).toEqual({ kind })
    expect(access.tokenFor('account-a')).toBe('token-1')
  })

  it.each<[string, TokenResponse, string]>([
    ['declined consent', { error: 'access_denied' }, 'refused'],
    ['another error', { error: 'temporarily_unavailable' }, 'unavailable'],
    ['a missing scope', { ...granted(), scope: 'openid' }, 'refused'],
    ['a missing token', { expires_in: 3600, scope }, 'unavailable'],
    ['no lifetime', { access_token: 'token-1', scope }, 'unavailable'],
  ])('grants nothing for %s', async (_name, response, kind) => {
    const { access, fetch, opened } = setup()
    await access.prepare()
    const result = access.request({ chooseAccount: true })
    opened().callback(response)
    expect(await result).toEqual({ kind })
    expect(fetch).not.toHaveBeenCalled()
  })

  it.each<[string, () => Promise<Response>, string]>([
    ['a missing ID', async () => account(undefined), 'unverified'],
    ['a blank ID', async () => account(' '), 'unverified'],
    ['an empty body', async () => new Response('null'), 'unverified'],
    ['a refused check', async () => account('account-a', 403), 'unverified'],
    ['a provider fault', async () => account('account-a', 503), 'unavailable'],
    ['a rate limit', async () => account('account-a', 429), 'unavailable'],
    ['a lost connection', async () => { throw new TypeError('offline') }, 'unavailable'],
  ])('grants nothing when verification gives %s', async (_name, respond, kind) => {
    const { access, fetch, connect } = setup()
    fetch.mockImplementation(respond)
    expect(await connect()).toEqual({ kind })
    expect(access.hasAccess('account-a')).toBe(false)
  })

  it('reports a library that throws as unavailable', async () => {
    const { access, requestAccessToken } = setup()
    await access.prepare()
    requestAccessToken.mockImplementationOnce(() => { throw new Error('broken') })
    expect(await access.request({ chooseAccount: true })).toEqual({ kind: 'unavailable' })
  })

  it('expires without contacting Google', async () => {
    const { access, connect, advance, fetch, initTokenClient } = setup()
    await connect()
    advance(3_599_999)
    expect(access.hasAccess('account-a')).toBe(true)
    advance(1)
    expect(access.hasAccess('account-a')).toBe(false)
    expect(access.tokenFor('account-a')).toBeUndefined()
    expect(fetch).toHaveBeenCalledTimes(1)
    expect(initTokenClient).toHaveBeenCalledTimes(1)
  })

  it('discards only the rejected token', async () => {
    const { access, connect } = setup()
    await connect('old')
    await connect('new')
    access.discard('old')
    expect(access.tokenFor('account-a')).toBe('new')
    access.discard('new')
    expect(access.hasAccess('account-a')).toBe(false)
  })

  it('ignores an abandoned window that answers late', async () => {
    const { access, fetch, opened } = setup()
    await access.prepare()
    const first = access.request({ chooseAccount: true })
    const second = access.request({ chooseAccount: true })
    expect(await first).toEqual({ kind: 'cancelled' })
    opened(0).callback(granted('late'))
    opened(0).error_callback({ type: 'popup_closed' })
    expect(fetch).not.toHaveBeenCalled()
    opened(1).callback(granted('current'))
    expect(await second).toEqual({ kind: 'granted', accountId: 'account-a' })
    expect(access.tokenFor('account-a')).toBe('current')
  })

  it('forgets access, including a verification still running', async () => {
    const { access, connect, fetch, opened } = setup()
    await connect()
    let respond!: (response: Response) => void
    fetch.mockReturnValueOnce(new Promise(resolve => { respond = resolve }))
    const pending = access.request({ chooseAccount: true })
    opened(1).callback(granted('late'))
    access.forget()
    expect(await pending).toEqual({ kind: 'cancelled' })
    respond(account('account-a'))
    await new Promise(resolve => setTimeout(resolve))
    expect(access.hasAccess('account-a')).toBe(false)
  })
})

describe('Google script', () => {
  const script = () => document.head.querySelector<HTMLScriptElement>('script[src="https://accounts.google.com/gsi/client"]')
  afterEach(() => {
    script()?.remove()
    vi.unstubAllGlobals()
  })

  it('resolves with the loaded library', async () => {
    const loading = loadGoogleIdentity()
    const oauth2 = { initTokenClient: vi.fn() }
    vi.stubGlobal('google', { accounts: { oauth2 } })
    script()!.onload!(new Event('load'))
    expect(await loading).toBe(oauth2)
  })

  it.each(['onerror', 'onload'] as const)('removes the script when %s leaves no library', async handler => {
    const loading = loadGoogleIdentity()
    script()![handler]!(new Event('done'))
    await expect(loading).rejects.toThrow('did not load')
    expect(script()).toBeNull()
  })
})
