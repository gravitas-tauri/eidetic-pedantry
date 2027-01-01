import { describe, expect, it, vi } from 'vitest'
import { discoverCopies } from '../src/core/sync/discovery'
import { syncCodec } from '../src/infra/importExport/sync'
import { createDriveReads } from '../src/infra/drive/driveReads'

interface File { id: string; name?: string; version?: string; appProperties?: Record<string, string>; contents: string | Uint8Array<ArrayBuffer> }

const copy = (id: string, owner: string, contents: File['contents'] = `${owner} history`): File =>
  ({ id, name: 'history.json', version: '7', appProperties: { collection: 'history', installationId: owner }, contents })
const listed = (id: string, owner: string, revision = '7') => ({ id, name: 'history.json', owner, revision })

/** Drive's documented responses for listing, metadata and contents, `pageSize` files at a time. */
function setup(files: File[] = [], pageSize = 2) {
  const access = { tokenFor: vi.fn((id: string): string | undefined => id === 'account-a' ? 'token-1' : undefined), discard: vi.fn() }
  const respond = async (input: unknown): Promise<Response> => {
    const url = new URL(String(input))
    expect(url.origin).toBe('https://www.googleapis.com')
    const visible = ({ id, name, version, appProperties }: File) => ({ id, name, version, appProperties })
    if (url.pathname === '/drive/v3/files') {
      expect(url.searchParams.get('spaces')).toBe('appDataFolder')
      expect(url.searchParams.get('fields')).toBe('nextPageToken,incompleteSearch,files(id,name,version,appProperties)')
      const start = Number(url.searchParams.get('pageToken') ?? 0)
      const end = start + pageSize
      return Response.json({
        incompleteSearch: false, files: files.slice(start, end).map(visible), ...(end < files.length && { nextPageToken: String(end) }),
      })
    }
    const file = files.find(({ id }) => url.pathname === `/drive/v3/files/${encodeURIComponent(id)}`)
    if (!file) return new Response(null, { status: 404 })
    if (url.searchParams.get('alt') === 'media') return new Response(file.contents)
    expect(url.searchParams.get('fields')).toBe('id,name,version,appProperties')
    return Response.json(visible(file))
  }
  const fetch = vi.fn<typeof globalThis.fetch>(respond)
  return { files, access, fetch, respond, reads: createDriveReads({ accountId: 'account-a', access, fetch }) }
}

describe('Drive enumeration', () => {
  it('follows every page, keeps same-name copies and ignores unrelated files', async () => {
    const { reads, fetch } = setup([
      { id: 'sample', name: 'history.json', version: '1', contents: 'ABC' },
      { ...copy('other', 'phone'), appProperties: { collection: 'samples', installationId: 'phone' } },
      copy('a', 'phone'), copy('b', 'laptop'), copy('c', 'phone'),
    ])
    expect(await reads.enumerate()).toEqual({ kind: 'ok', value: [listed('a', 'phone'), listed('b', 'laptop'), listed('c', 'phone')] })
    expect(fetch).toHaveBeenCalledTimes(3)
    for (const [, init] of fetch.mock.calls) {
      expect(init).toMatchObject({ cache: 'no-store', headers: { Authorization: 'Bearer token-1' }, signal: expect.any(AbortSignal) })
    }
  })

  it('reports an empty collection', async () => {
    expect(await setup().reads.enumerate()).toEqual({ kind: 'ok', value: [] })
  })

  it.each<[string, unknown]>([
    ['a partial search', { files: [], incompleteSearch: true }],
    ['no file list', {}],
    ['a file that is not an object', { files: [null] }],
    ['an unusable page token', { files: [], nextPageToken: 5 }],
    ['a repeated page token', { files: [], nextPageToken: '2' }],
    ['a copy without an owner', { files: [{ id: 'a', name: 'n', version: '1', appProperties: { collection: 'history' } }] }],
    ['a copy without a version', { files: [{ ...copy('a', 'phone'), version: undefined }] }],
  ])('is incomplete for %s', async (_name, page) => {
    const { reads, fetch } = setup()
    fetch.mockImplementation(async () => Response.json(page))
    expect(await reads.enumerate()).toEqual({ kind: 'incomplete' })
  })

  it('is incomplete for a response that is not JSON', async () => {
    const { reads, fetch } = setup()
    fetch.mockResolvedValueOnce(new Response('{"files":['))
    expect(await reads.enumerate()).toEqual({ kind: 'incomplete' })
  })

  it('returns no partial list when a later page fails', async () => {
    const { reads, fetch, respond } = setup([copy('a', 'phone'), copy('b', 'laptop'), copy('c', 'tablet')])
    fetch.mockImplementationOnce(respond).mockResolvedValueOnce(new Response(null, { status: 503 }))
    expect(await reads.enumerate()).toEqual({ kind: 'unavailable' })
  })
})

describe('Drive reads', () => {
  it('returns the contents with the version they were read at', async () => {
    const { reads } = setup([copy('a/b', 'phone', 'Grüße')])
    expect(await reads.read('a/b')).toEqual({ kind: 'ok', value: { ...listed('a/b', 'phone'), contents: 'Grüße' } })
  })

  it.each([['before', 1], ['after', 2]])('rejects a copy replaced just %s its contents are sent', async (_name, call) => {
    const { reads, files, fetch, respond } = setup([copy('a', 'phone', 'old')])
    let calls = 0
    fetch.mockImplementation(async input => {
      if (calls++ === call) Object.assign(files[0]!, { version: '8', contents: 'new' })
      return respond(input)
    })
    expect(await reads.read('a')).toEqual({ kind: 'incomplete' })
    expect(await reads.read('a')).toMatchObject({ kind: 'ok', value: { revision: '8', contents: 'new' } })
  })

  it.each([0, 1, 2])('is incomplete if the copy is gone at request %i', async call => {
    const { reads, files, fetch, respond } = setup([copy('a', 'phone')])
    let calls = 0
    fetch.mockImplementation(async input => {
      if (calls++ === call) files.pop()
      return respond(input)
    })
    expect(await reads.read('a')).toEqual({ kind: 'incomplete' })
  })

  it('never downloads a file outside the collection', async () => {
    const { reads, fetch } = setup([{ id: 'sample', name: 'history.json', version: '1', contents: 'ABC' }])
    expect(await reads.read('sample')).toEqual({ kind: 'incomplete' })
    expect(fetch).toHaveBeenCalledTimes(1)
  })

  it('rejects damaged text', async () => {
    const { reads } = setup([copy('a', 'phone', new Uint8Array([0x22, 0xff, 0x22]))])
    expect(await reads.read('a')).toEqual({ kind: 'incomplete' })
  })
})

describe('Drive access', () => {
  it('sends nothing without access for this account', async () => {
    const { reads, access, fetch } = setup([copy('a', 'phone')])
    access.tokenFor.mockReturnValue(undefined)
    expect(await reads.enumerate()).toEqual({ kind: 'unavailable' })
    expect(await reads.read('a')).toEqual({ kind: 'unavailable' })
    expect(access.tokenFor).toHaveBeenCalledWith('account-a')
    expect(fetch).not.toHaveBeenCalled()
  })

  it('stops a read when access expires partway', async () => {
    const { reads, access, fetch } = setup([copy('a', 'phone')])
    access.tokenFor.mockReturnValueOnce('token-1').mockReturnValue(undefined)
    expect(await reads.read('a')).toEqual({ kind: 'unavailable' })
    expect(fetch).toHaveBeenCalledTimes(1)
  })

  it.each([[401, true], [403, false], [429, false], [500, false]])('reports HTTP %i as unavailable', async (status, discards) => {
    const { reads, access, fetch } = setup([copy('a', 'phone')])
    fetch.mockImplementation(async () => new Response(null, { status }))
    expect(await reads.enumerate()).toEqual({ kind: 'unavailable' })
    expect(await reads.read('a')).toEqual({ kind: 'unavailable' })
    expect(access.discard.mock.calls).toEqual(discards ? [['token-1'], ['token-1']] : [])
  })

  it('reports a connection lost before or during a response as unavailable', async () => {
    const { reads, fetch } = setup()
    fetch.mockRejectedValueOnce(new TypeError('offline'))
    expect(await reads.enumerate()).toEqual({ kind: 'unavailable' })
    fetch.mockResolvedValueOnce(new Response(new ReadableStream({ start: stream => stream.error(new TypeError('dropped')) })))
    expect(await reads.enumerate()).toEqual({ kind: 'unavailable' })
  })
})

describe('discovery through Drive', () => {
  const connection = { installationId: 'phone', accountId: 'account-a' }
  const history = { events: [], settings: {}, settingsHistory: { version: 1 as const, records: [] }, savedLexemes: [] }
  const published = (id: string, owner: string) =>
    copy(id, owner, syncCodec.encode({ installationId: owner, publicationId: `${id}-1` }, history))
  const observed = (id: string, owner: string) =>
    ({ id, owner, revision: '7', holds: { eventIds: [], settingsRecordIds: [], settingKeys: [], savedLexemes: [] } })
  const exchange = { joined: true as const, observed: ['a', 'b', 'c'].map(id => observed(id, `owner-${id}`)) }

  it('accepts every copy, and stops when a known one disappears', async () => {
    const { reads, files } = setup(['a', 'b', 'c'].map(id => published(id, `owner-${id}`)))
    expect(await discoverCopies(reads, syncCodec.decode, connection, exchange)).toMatchObject({
      kind: 'ok', copies: exchange.observed.map(copy => ({ observed: copy })),
    })
    files.pop()
    expect(await discoverCopies(reads, syncCodec.decode, connection, exchange)).toEqual({
      kind: 'problem', problem: { kind: 'missing', copyIds: ['c'] },
    })
  })
})
