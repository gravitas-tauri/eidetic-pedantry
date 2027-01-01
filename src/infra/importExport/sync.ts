import { canonical, normalizeLog } from '../../core/log'
import { BackupFormatError } from '../../core/restore'
import type { CopyCodec } from '../../core/sync/exchange'
import { fields, rejectDuplicateKeys, validateJsonBackup, type JsonBackup } from './json'

type Payload = Required<Extract<JsonBackup, { version: 2 }>>

export interface SyncEnvelope {
  version: 1
  installationId: string
  publicationId: string
  payload: Payload
}

// Only the three record collections are unordered. Arrays inside records retain their order.
function orderedPayload(payload: unknown): Payload {
  validateJsonBackup(payload)
  if (payload.version !== 2 || !payload.savedLexemes) throw new BackupFormatError('$.payload')
  return {
    ...payload,
    events: normalizeLog(payload.events),
    settingsHistory: { version: 1, records: normalizeLog(payload.settingsHistory.records) },
    savedLexemes: [...payload.savedLexemes].sort((a, b) =>
      a.lexeme.id < b.lexeme.id ? -1 : a.lexeme.id > b.lexeme.id ? 1 : 0),
  }
}

function envelope(value: unknown): SyncEnvelope {
  fields(value, '$', ['version', 'installationId', 'publicationId', 'payload'])
  if (value.version !== 1) throw new BackupFormatError('$.version')
  if (typeof value.installationId !== 'string' || !value.installationId.trim()) throw new BackupFormatError('$.installationId')
  if (typeof value.publicationId !== 'string' || !value.publicationId.trim()) throw new BackupFormatError('$.publicationId')
  return {
    version: 1, installationId: value.installationId, publicationId: value.publicationId,
    payload: orderedPayload(value.payload),
  }
}

export function canonicalPayloadBytes(payload: Payload): Uint8Array {
  return new TextEncoder().encode(canonical(orderedPayload(payload)))
}

export function writeSyncEnvelope(value: SyncEnvelope): string {
  return canonical(envelope(value))
}

export function readSyncEnvelope(source: string): SyncEnvelope {
  const value: unknown = JSON.parse(source)
  rejectDuplicateKeys(source)
  return envelope(value)
}

export const syncCodec: CopyCodec = {
  decode: readSyncEnvelope,
  encode: (ids, history) => writeSyncEnvelope({ version: 1, ...ids, payload: { version: 2, ...history } }),
}
