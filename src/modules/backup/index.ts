import type { SavedLexeme } from '../../core/ports/LexiconStore'
import { reduceEvents } from '../../core/events'
import type { Event } from '../../core/events'
import type { Clock } from '../../core/ports/Clock'
import type { Scheduler } from '../../core/scheduler'
import type { Settings, SettingsHistory, Storage } from '../../core/storage'

export interface BackupServices {
  clock: Clock
  scheduler: Scheduler
  storage: Pick<Storage, 'lexiconStore' | 'readEvents' | 'readSettings' | 'readSettingsHistory' | 'readSettingsSnapshot'>
}

export interface BackupCodec {
  write(events: readonly Event[], settings: Settings, history: SettingsHistory, savedLexemes: readonly SavedLexeme[]): string
  read(text: string): { events: readonly Event[]; settings: Settings; settingsHistory?: SettingsHistory; savedLexemes?: readonly SavedLexeme[] }
}

// Both inputs are validated JSON. Object key order is immaterial, array indices matter.
function sameValue(a: unknown, b: unknown): boolean {
  if (a === b) return true
  if (!a || !b || typeof a !== 'object' || typeof b !== 'object' || Array.isArray(a) !== Array.isArray(b)) return false
  const keys = Object.keys(a)
  return keys.length === Object.keys(b).length && keys.every(key =>
    Object.prototype.hasOwnProperty.call(b, key) && sameValue(Reflect.get(a, key), Reflect.get(b, key)))
}

function fileName(date: Date) {
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `eidetic-pedantry-backup-${date.getFullYear()}-${month}-${day}.json`
}

export class BackupCheckError extends Error {}

export async function prepareBackup({ clock, storage, scheduler }: BackupServices, codec: BackupCodec, signal?: AbortSignal) {
  const name = fileName(new Date(clock.now()))
  const events = await storage.readEvents()
  if (signal?.aborted) return null
  const snapshot = await storage.readSettingsSnapshot?.()
  const settings = snapshot?.settings ?? await storage.readSettings()
  if (signal?.aborted) return null
  const history = snapshot?.settingsHistory ?? await storage.readSettingsHistory()
  if (signal?.aborted) return null
  const savedLexemes = await storage.lexiconStore?.savedLexemes() ?? []
  if (signal?.aborted || (!savedLexemes.length && !events.length && !Object.keys(settings).length && !history.records.length)) return null

  const notes = reduceEvents(events, scheduler).notes.length
  const bytes = new TextEncoder().encode(codec.write(events, settings, history, savedLexemes))
  let checked
  try {
    checked = codec.read(new TextDecoder('utf-8', { fatal: true }).decode(bytes))
  } catch {
    throw new BackupCheckError()
  }
  if (!sameValue(savedLexemes, checked.savedLexemes) || !sameValue(events, checked.events) || !sameValue(settings, checked.settings) || !sameValue(history, checked.settingsHistory)) throw new BackupCheckError()
  return { notes, events: events.length, file: { name, mime: 'application/json', bytes } }
}
