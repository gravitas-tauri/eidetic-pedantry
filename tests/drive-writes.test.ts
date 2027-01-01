import { describe, expect, it, vi } from 'vitest'
import { driveError, memoryDrive, type Respond } from './memory-drive'
import { syncContract, written } from './sync-contract'

describe('Drive sync', () => {
  syncContract(() => {
    const drive = memoryDrive()
    return owner => drive.connect(owner).sync
  })
})

const operations = ['create', 'replace'] as const
type Operation = typeof operations[number]
type Phone = ReturnType<ReturnType<typeof memoryDrive>['connect']>

/** A phone with one copy holding AB, and how it writes ABC. Requests so far are forgotten. */
async function setup() {
  const drive = memoryDrive()
  const phone = drive.connect('phone')
  const { id } = written(await phone.sync.create('history.json', 'AB'))
  phone.fetch.mockClear()
  return {
    ...phone, drive, id,
    write: (operation: Operation) => operation === 'create' ? phone.sync.create('history.json', 'ABC') : phone.sync.replace(id, 'ABC'),
    contents: () => [...drive.files.values()].map(file => file.contents),
  }
}

/** Answer one step of a write differently. */
function intercept({ fetch, respond }: Pick<Phone, 'fetch' | 'respond'>, step: 'open' | 'send', answer: Respond) {
  fetch.mockImplementation((url, init) => {
    const isStep = step === 'send' ? init.method === 'PUT' : init.method === 'POST' || init.method === 'PATCH'
    return isStep ? answer(url, init) : respond(url, init)
  })
}
const sent = ({ fetch }: Pick<Phone, 'fetch'>) => fetch.mock.calls.filter(([, init]) => init.method === 'PUT').length

describe('Drive writes', () => {
  it('creates a marked copy in the app folder, sending the token only to open the upload', async () => {
    const { sync, fetch } = memoryDrive().connect('phone')
    expect(await sync.create('history.json', 'Grüße')).toEqual({
      kind: 'ok', value: { id: 'file-1', name: 'history.json', owner: 'phone', revision: '1' },
    })
    expect(fetch).toHaveBeenCalledTimes(2)
    const [[opened, opening], [, sending]] = fetch.mock.calls as [Parameters<Respond>, Parameters<Respond>]
    expect(opened).toBe('https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&fields=id%2Cname%2Cversion%2CappProperties')
    expect(opening).toMatchObject({ method: 'POST', headers: { Authorization: 'Bearer token-1' }, signal: expect.any(AbortSignal) })
    expect(JSON.parse(opening.body as string)).toEqual({
      name: 'history.json', parents: ['appDataFolder'], mimeType: 'application/json',
      appProperties: { collection: 'history', installationId: 'phone' },
    })
    expect(sending).toMatchObject({ method: 'PUT', body: 'Grüße', signal: expect.any(AbortSignal) })
    expect(new Headers(sending.headers).has('Authorization')).toBe(false)
  })

  it('never opens an upload to a file outside the collection', async () => {
    const phone = await setup()
    phone.drive.files.get(phone.id)!.appProperties = { installationId: 'phone' }
    expect(await phone.write('replace')).toEqual({ kind: 'rejected' })
    expect(phone.fetch).toHaveBeenCalledTimes(1)
  })

  it('rejects a replacement if the copy disappears after the ownership check', async () => {
    const phone = await setup()
    intercept(phone, 'open', (url, init) => {
      phone.drive.files.clear()
      return phone.respond(url, init)
    })
    expect(await phone.write('replace')).toEqual({ kind: 'rejected' })
    expect(phone.contents()).toEqual([])
  })
})

describe.each(operations)('a failed Drive %s', operation => {
  const refusals: [string, () => Response, string][] = [
    ['full storage', () => driveError(403, 'storageQuotaExceeded'), 'storageFull'],
    ['a rate limit', () => driveError(403, 'userRateLimitExceeded'), 'unavailable'],
    ['an unexplained 403', () => new Response('<html>', { status: 403 }), 'unavailable'],
    ['too many requests', () => driveError(429, 'rateLimitExceeded'), 'unavailable'],
    ['rejected access', () => driveError(401, 'authError'), 'unavailable'],
    ['an invalid request', () => driveError(400, 'badRequest'), 'rejected'],
    ['contents that are too large', () => new Response(null, { status: 413 }), 'rejected'],
  ]
  it.each(refusals.flatMap(([name, answer, kind]) => (['open', 'send'] as const).map(step => [name, step, answer, kind] as const)))(
    'reports %s at the %s step as certain', async (_name, step, answer, kind) => {
      const phone = await setup()
      intercept(phone, step, async () => answer())
      expect(await phone.write(operation)).toEqual({ kind })
      expect(sent(phone)).toBe(step === 'send' ? 1 : 0)
      expect(phone.contents()).toEqual(['AB'])
    })

  it.each<[string, Respond]>([
    ['a server error', async () => new Response(null, { status: 503 })],
    ['a lost connection', async () => { throw new TypeError('offline') }],
    ['no upload address', async () => new Response(null)],
    ['an upload address elsewhere', async () => new Response(null, { headers: { Location: 'https://www.googleapis.com.example/upload' } })],
  ])('sends no contents after %s', async (_name, answer) => {
    const phone = await setup()
    intercept(phone, 'open', answer)
    expect(await phone.write(operation)).toEqual({ kind: 'unavailable' })
    expect(sent(phone)).toBe(0)
  })

  it.each<[string, (landed: Response) => Response]>([
    ['the connection drops', () => { throw new TypeError('dropped') }],
    ['the response is cut short', () => new Response(new ReadableStream({ start: stream => stream.error(new TypeError('dropped')) }))],
    ['the server reports an error', () => new Response(null, { status: 500 })],
    ['the upload is reported unfinished', () => new Response(null, { status: 308 })],
    ['the upload has expired', () => driveError(404, 'notFound')],
    ['the response is not JSON', () => new Response('{"id":')],
    ['the response describes another copy', () => Response.json({
      id: 'other', name: 'other.json', version: '1', appProperties: { collection: 'history', installationId: 'phone' },
    })],
    ['the response names another owner', () => Response.json({
      id: 'file-1', name: 'history.json', version: '1', appProperties: { collection: 'history', installationId: 'laptop' },
    })],
  ])('is uncertain and sent only once if it lands but %s', async (_name, answer) => {
    const phone = await setup()
    intercept(phone, 'send', async (url, init) => answer(await phone.respond(url, init)))
    expect(await phone.write(operation)).toEqual({ kind: 'uncertain' })
    expect(sent(phone)).toBe(1)
    expect(phone.contents()).toEqual(operation === 'create' ? ['AB', 'ABC'] : ['ABC'])
  })

  it('stops before sending contents if access ends once the upload is open', async () => {
    const phone = await setup()
    intercept(phone, 'open', (url, init) => {
      phone.access.tokenFor.mockReturnValue(undefined)
      return phone.respond(url, init)
    })
    expect(await phone.write(operation)).toEqual({ kind: 'unavailable' })
    expect(sent(phone)).toBe(0)
  })

  it('makes no request without access, and drops a token that Drive rejects', async () => {
    const phone = await setup()
    phone.access.tokenFor.mockReturnValueOnce(undefined)
    expect(await phone.write(operation)).toEqual({ kind: 'unavailable' })
    expect(phone.fetch).not.toHaveBeenCalled()
    intercept(phone, 'open', async () => driveError(401, 'authError'))
    await phone.write(operation)
    expect(phone.access.discard.mock.calls).toEqual([['token-1']])
  })

  it('gives up on a stalled upload without claiming that nothing was written', async () => {
    const limit = new AbortController()
    const timeout = vi.spyOn(AbortSignal, 'timeout').mockReturnValue(limit.signal)
    try {
      const phone = await setup()
      intercept(phone, 'send', (_url, init) => new Promise((_resolve, reject) => {
        init.signal!.addEventListener('abort', () => reject(init.signal!.reason as Error))
        limit.abort()
      }))
      expect(await phone.write(operation)).toEqual({ kind: 'uncertain' })
      expect(timeout).toHaveBeenLastCalledWith(120_000)
    } finally {
      timeout.mockRestore()
    }
  })
})
