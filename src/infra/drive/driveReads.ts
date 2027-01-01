import type { Sync, SyncCopy } from '../../core/ports/Sync'
import type { GoogleAccess } from './googleAccess'

const filesUrl = 'https://www.googleapis.com/drive/v3/files'
const fileFields = 'id,name,version,appProperties'
/** Marks the files that belong to the sync collection. Every installation must use the same value. */
const collection = 'history'
const metadataTimeout = 20_000
/** A whole history can be large and the connection slow. */
const contentsTimeout = 120_000

interface Options {
  accountId: string
  access: Pick<GoogleAccess, 'tokenFor' | 'discard'>
  fetch: typeof fetch
}

type Failure = { kind: 'unavailable' | 'incomplete' }
type Result<T> = { kind: 'ok'; value: T } | Failure

const unavailable: Failure = { kind: 'unavailable' }
const incomplete: Failure = { kind: 'incomplete' }

/** Read one account's sync collection in Drive's hidden app folder. Revisions are Drive's file versions. */
export function createDriveReads({ accountId, access, fetch }: Options): Pick<Sync, 'enumerate' | 'read'> {
  async function get(url: string, timeout: number): Promise<Result<string> | { kind: 'notFound' }> {
    const token = access.tokenFor(accountId)
    if (token === undefined) return unavailable
    let bytes: ArrayBuffer
    try {
      const response = await fetch(url, {
        cache: 'no-store', headers: { Authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(timeout),
      })
      if (response.status === 401) access.discard(token)
      if (response.status === 404) return { kind: 'notFound' }
      if (!response.ok) return unavailable
      bytes = await response.arrayBuffer()
    } catch {
      return unavailable
    }
    try {
      // Lenient decoding would silently replace damaged characters.
      return { kind: 'ok', value: new TextDecoder('utf-8', { fatal: true }).decode(bytes) }
    } catch {
      return incomplete
    }
  }

  async function readMetadata(url: string): Promise<Result<SyncCopy>> {
    const response = await get(`${url}?${new URLSearchParams({ fields: fileFields })}`, metadataTimeout)
    if (response.kind === 'notFound') return incomplete
    if (response.kind !== 'ok') return response
    const file = parseObject(response.value)
    const copy = file && isInCollection(file) ? toCopy(file) : undefined
    return copy ? { kind: 'ok', value: copy } : incomplete
  }

  return {
    async enumerate() {
      const copies: SyncCopy[] = []
      const seen = new Set<string>()
      let pageToken: string | undefined
      for (;;) {
        const query = new URLSearchParams({
          spaces: 'appDataFolder', pageSize: '1000', fields: `nextPageToken,incompleteSearch,files(${fileFields})`,
        })
        if (pageToken !== undefined) query.set('pageToken', pageToken)
        const response = await get(`${filesUrl}?${query}`, metadataTimeout)
        if (response.kind === 'notFound') return unavailable
        if (response.kind !== 'ok') return response

        const page = parseObject(response.value)
        if (!page || !Array.isArray(page.files) || page.incompleteSearch === true) return incomplete
        for (const file of page.files as unknown[]) {
          if (!isObject(file)) return incomplete
          if (!isInCollection(file)) continue
          const copy = toCopy(file)
          // Leaving it out would hide part of the history.
          if (!copy) return incomplete
          copies.push(copy)
        }

        const next = page.nextPageToken
        if (next === undefined) return { kind: 'ok', value: copies }
        // A repeated token would never reach the last page.
        if (!isText(next) || seen.has(next)) return incomplete
        seen.add(next)
        pageToken = next
      }
    },

    async read(id) {
      const url = `${filesUrl}/${encodeURIComponent(id)}`
      const before = await readMetadata(url)
      if (before.kind !== 'ok') return before
      const contents = await get(`${url}?alt=media`, contentsTimeout)
      if (contents.kind === 'notFound') return incomplete
      if (contents.kind !== 'ok') return contents
      const after = await readMetadata(url)
      if (after.kind !== 'ok') return after
      // Otherwise the contents could belong to either version.
      if (after.value.id !== id || before.value.revision !== after.value.revision) return incomplete
      return { kind: 'ok', value: { ...after.value, contents: contents.value } }
    },
  }
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isText(value: unknown): value is string {
  return typeof value === 'string' && value.trim() !== ''
}

function parseObject(source: string): Record<string, unknown> | undefined {
  try {
    const value: unknown = JSON.parse(source)
    return isObject(value) ? value : undefined
  } catch {
    return undefined
  }
}

function isInCollection({ appProperties }: Record<string, unknown>): boolean {
  return isObject(appProperties) && appProperties.collection === collection
}

function toCopy({ id, name, version, appProperties }: Record<string, unknown>): SyncCopy | undefined {
  const owner = isObject(appProperties) ? appProperties.installationId : undefined
  return isText(id) && isText(name) && isText(version) && isText(owner) ? { id, name, owner, revision: version } : undefined
}
