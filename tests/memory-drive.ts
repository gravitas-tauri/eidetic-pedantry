import { vi } from 'vitest'
import { createDriveSync } from '../src/infra/drive/driveSync'

interface File { id: string; name: string; version: number; appProperties: Record<string, string>; contents: string }
export type Respond = (url: string, init: RequestInit) => Promise<Response>

const origin = 'https://www.googleapis.com'
const upload = '/upload/drive/v3/files'

export const driveError = (status: number, reason: string) =>
  Response.json({ error: { code: status, errors: [{ domain: 'global', reason }] } }, { status })

/** One account's app folder, answering Drive's documented requests. Override `fetch` to simulate faults. */
export function memoryDrive() {
  const files = new Map<string, File>()
  let sequence = 0
  const uploads = new Map<string, (contents: string) => File>()
  const visible = ({ id, name, version, appProperties }: File) => ({ id, name, version: String(version), appProperties })

  const respond: Respond = async (input, init) => {
    const url = new URL(input)
    if (url.origin !== origin) throw new TypeError(`Unexpected request to ${url.origin}`)
    const method = init.method ?? 'GET'
    const session = url.searchParams.get('upload_id')
    if (method === 'PUT' && session !== null) {
      const finish = uploads.get(session)
      if (!finish) return driveError(404, 'notFound')
      uploads.delete(session)
      return Response.json(visible(finish(init.body as string)))
    }

    if (new Headers(init.headers).get('Authorization') !== 'Bearer token-1') return driveError(401, 'authError')
    const id = decodeURIComponent(url.pathname.split('/files/')[1] ?? '')
    const file = files.get(id)
    if (id && !file) return driveError(404, 'notFound')
    if (url.pathname.startsWith(upload) && method === (file ? 'PATCH' : 'POST') && url.searchParams.get('uploadType') === 'resumable') {
      const metadata = JSON.parse(init.body as string) as Partial<File> & { parents?: string[] }
      if (!file && metadata.parents?.[0] !== 'appDataFolder') return driveError(403, 'insufficientFilePermissions')
      const next = `upload-${++sequence}`
      uploads.set(next, contents => {
        const stored = file ?? { id: `file-${files.size + 1}`, name: metadata.name!, version: 0, appProperties: metadata.appProperties ?? {}, contents }
        Object.assign(stored, { contents, version: stored.version + 1 })
        files.set(stored.id, stored)
        return stored
      })
      return new Response(null, { headers: { Location: `${origin}${upload}?uploadType=resumable&upload_id=${next}` } })
    }
    if (method !== 'GET') return driveError(400, 'badRequest')
    if (!file) return Response.json({ incompleteSearch: false, files: [...files.values()].map(visible) })
    return url.searchParams.get('alt') === 'media' ? new Response(file.contents) : Response.json(visible(file))
  }

  return {
    files,
    connect(installationId: string) {
      const access = {
        tokenFor: vi.fn((accountId: string): string | undefined => accountId === 'account' ? 'token-1' : undefined),
        discard: vi.fn(),
      }
      const fetch = vi.fn<Respond>(respond)
      const sync = createDriveSync({ accountId: 'account', installationId, access, fetch: fetch as typeof globalThis.fetch })
      return { sync, access, fetch, respond }
    },
  }
}
