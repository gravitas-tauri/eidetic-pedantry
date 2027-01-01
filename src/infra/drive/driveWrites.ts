import type { Sync, SyncCopy, SyncWriteResult } from '../../core/ports/Sync'
import {
  authorise, contentsTimeout, createDriveFiles, fileFields, isObject, metadataTimeout,
  parseObject, toCopy, type DriveOptions,
} from './driveFiles'

const uploadUrl = 'https://www.googleapis.com/upload/drive/v3/files'
const contentType = 'application/json'

export interface DriveWriteOptions extends DriveOptions {
  /** Marks created copies. Only copies with this owner can be replaced. */
  installationId: string
}

type Refusal = { kind: 'unavailable' | 'rejected' | 'storageFull' }

/**
 * Write this installation's copies in Drive's hidden app folder. Each write first opens an upload, which changes
 * nothing, then sends the contents once. Only that second request can leave the outcome uncertain.
 */
export function createDriveWrites(options: DriveWriteOptions): Pick<Sync, 'create' | 'replace'> {
  const { accountId, installationId, access, fetch } = options
  const { collection, isInCollection, readMetadata } = createDriveFiles(options)

  /** The address that accepts the contents. It works without the token, so never store or log it. */
  async function openUpload(method: 'POST' | 'PATCH', target: string, metadata: object): Promise<{ kind: 'ok'; value: string } | Refusal> {
    const token = access.tokenFor(accountId)
    if (token === undefined) return { kind: 'unavailable' }
    try {
      const response = await fetch(`${target}?${new URLSearchParams({ uploadType: 'resumable', fields: fileFields })}`, {
        method, body: JSON.stringify(metadata), cache: 'no-store',
        headers: { ...authorise(token), 'Content-Type': 'application/json; charset=UTF-8' },
        signal: AbortSignal.timeout(metadataTimeout),
      })
      if (response.status === 401) access.discard(token)
      // The copy to replace is gone.
      if (response.status === 404) return { kind: 'rejected' }
      if (!response.ok) return await refusal(response) ?? { kind: 'unavailable' }
      const address = response.headers.get('Location')
      return address?.startsWith('https://www.googleapis.com/') ? { kind: 'ok', value: address } : { kind: 'unavailable' }
    } catch {
      return { kind: 'unavailable' }
    }
  }

  async function upload(method: 'POST' | 'PATCH', target: string, metadata: object, contents: string, isExpected: (copy: SyncCopy) => boolean): Promise<SyncWriteResult> {
    const opened = await openUpload(method, target, metadata)
    if (opened.kind !== 'ok') return opened
    // The address would still work after access ends or moves to another account.
    if (access.tokenFor(accountId) === undefined) return { kind: 'unavailable' }
    try {
      const response = await fetch(opened.value, {
        method: 'PUT', body: contents, cache: 'no-store', headers: { 'Content-Type': contentType },
        signal: AbortSignal.timeout(contentsTimeout),
      })
      if (!response.ok) return await refusal(response) ?? { kind: 'uncertain' }
      const file = parseObject(await response.text())
      const copy = file && isInCollection(file) ? toCopy(file) : undefined
      return copy?.owner === installationId && isExpected(copy) ? { kind: 'ok', value: copy } : { kind: 'uncertain' }
    } catch {
      return { kind: 'uncertain' }
    }
  }

  return {
    create: (name, contents) => upload('POST', uploadUrl, {
      name, parents: ['appDataFolder'], mimeType: contentType, appProperties: { collection, installationId },
    }, contents, copy => copy.name === name),

    async replace(id, contents) {
      const target = await readMetadata(id)
      if (target.kind === 'unavailable') return { kind: 'unavailable' }
      if (target.kind !== 'ok' || target.value.id !== id || target.value.owner !== installationId) return { kind: 'rejected' }
      return upload('PATCH', `${uploadUrl}/${encodeURIComponent(id)}`, {}, contents, copy => copy.id === id)
    },
  }
}

/** Why Drive certainly wrote nothing. Undefined if the response does not prove that, as with server errors. */
async function refusal(response: Response): Promise<Refusal | undefined> {
  switch (response.status) {
    case 400: case 413: return { kind: 'rejected' }
    case 401: case 429: return { kind: 'unavailable' }
    // Drive also uses 403 for rate limits and policy.
    case 403: return { kind: await isStorageFull(response) ? 'storageFull' : 'unavailable' }
    default: return undefined
  }
}

async function isStorageFull(response: Response): Promise<boolean> {
  try {
    const error = parseObject(await response.text())?.error
    return isObject(error) && Array.isArray(error.errors)
      && error.errors.some((entry: unknown) => isObject(entry) && entry.reason === 'storageQuotaExceeded')
  } catch {
    return false
  }
}
