import type { SyncCopy } from '../../core/ports/Sync'
import type { GoogleAccess } from './googleAccess'

export const filesUrl = 'https://www.googleapis.com/drive/v3/files'
export const fileFields = 'id,name,version,appProperties'
export const metadataTimeout = 20_000
/** A whole history can be large and the connection slow. */
export const contentsTimeout = 120_000

export interface DriveOptions {
  accountId: string
  access: Pick<GoogleAccess, 'tokenFor' | 'discard'>
  fetch: typeof fetch
  /** Marks the files that belong to the sync collection. Every installation must use the same value. Defaults to `history`. */
  collection?: string
}

type Failure = { kind: 'unavailable' | 'incomplete' }
type Result<T> = { kind: 'ok'; value: T } | Failure

export const unavailable: Failure = { kind: 'unavailable' }
export const incomplete: Failure = { kind: 'incomplete' }

export const fileUrl = (id: string) => `${filesUrl}/${encodeURIComponent(id)}`
export const authorise = (token: string) => ({ Authorization: `Bearer ${token}` })

/** Requests shared by reads and writes of one account's collection. */
export function createDriveFiles({ accountId, access, fetch, collection = 'history' }: DriveOptions) {
  const isInCollection = ({ appProperties }: Record<string, unknown>) => isObject(appProperties) && appProperties.collection === collection

  /** Get text, bypassing the browser cache. */
  async function get(url: string, timeout: number): Promise<Result<string> | { kind: 'notFound' }> {
    const token = access.tokenFor(accountId)
    if (token === undefined) return unavailable
    let bytes: ArrayBuffer
    try {
      const response = await fetch(url, {
        cache: 'no-store', headers: authorise(token), signal: AbortSignal.timeout(timeout),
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

  /** Incomplete if the file is gone, outside the collection or missing details. */
  async function readMetadata(id: string): Promise<Result<SyncCopy>> {
    const response = await get(`${fileUrl(id)}?${new URLSearchParams({ fields: fileFields })}`, metadataTimeout)
    if (response.kind === 'notFound') return incomplete
    if (response.kind !== 'ok') return response
    const file = parseObject(response.value)
    const copy = file && isInCollection(file) ? toCopy(file) : undefined
    return copy ? { kind: 'ok', value: copy } : incomplete
  }

  return { collection, get, isInCollection, readMetadata }
}

export function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

export function isText(value: unknown): value is string {
  return typeof value === 'string' && value.trim() !== ''
}

export function parseObject(source: string): Record<string, unknown> | undefined {
  try {
    const value: unknown = JSON.parse(source)
    return isObject(value) ? value : undefined
  } catch {
    return undefined
  }
}

export function toCopy({ id, name, version, appProperties }: Record<string, unknown>): SyncCopy | undefined {
  const owner = isObject(appProperties) ? appProperties.installationId : undefined
  return isText(id) && isText(name) && isText(version) && isText(owner) ? { id, name, owner, revision: version } : undefined
}
