import { validFilter } from '../../core/selection/saved'
import type { SavedLexeme } from '../../core/ports/LexiconStore'
import { validLexeme } from '../lexicon/validate'
import { validGrammar, validLexemeId, validLexiconVersion } from '../../core/lexicon'
import type { Event } from '../../core/events'
import { BackupFormatError } from '../../core/restore'
import type { Settings, SettingsHistory } from '../../core/storage'
import { validFormCard } from '../../core/model/formCard'
import { validDeckDescription, validDefaultCardTypes } from '../../core/model'

export type JsonBackup = {
  readonly events: readonly Event[]
  readonly settings: Settings
} & (
  | { readonly version: 1 }
  | { readonly version: 2; readonly savedLexemes?: readonly SavedLexeme[]; readonly settingsHistory: SettingsHistory }
)

function fail(path: string): never {
  throw new BackupFormatError(path)
}

function object(value: unknown, path: string): asserts value is Record<string, unknown> {
  if (value === null || typeof value !== 'object' || Array.isArray(value) || (Object.getPrototypeOf(value) !== Object.prototype && Object.getPrototypeOf(value) !== null)) fail(path)
}

export function fields(value: unknown, path: string, required: string[], optional: string[] = []): asserts value is Record<string, unknown> {
  object(value, path)
  for (const key of required) if (!Object.prototype.hasOwnProperty.call(value, key)) fail(`${path}.${key}`)
  for (const key of Object.keys(value)) if (!required.includes(key) && !optional.includes(key)) fail(`${path}.${key}`)
}

function text(value: unknown, path: string, nonempty = false): void {
  if (typeof value !== 'string' || (nonempty && !value)) fail(path)
}

function version(value: unknown, path: string): void {
  if (value !== 1) fail(path)
}

function timestamp(value: unknown, path: string): void {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(value) || !Number.isFinite(Date.parse(value)) || new Date(value).toISOString() !== value) fail(path)
}

function json(value: unknown, path: string, ancestors = new Set<object>()): void {
  if (value === null || typeof value === 'string' || typeof value === 'boolean') return
  if (typeof value === 'number') {
    if (!Number.isFinite(value) || Object.is(value, -0)) fail(path)
    return
  }
  if (typeof value !== 'object' || ancestors.has(value)) fail(path)
  ancestors.add(value)
  if (Array.isArray(value)) {
    if (Reflect.ownKeys(value).length !== value.length + 1) fail(path)
    for (let i = 0; i < value.length; i++) {
      const descriptor = Object.getOwnPropertyDescriptor(value, i)
      if (!descriptor || !descriptor.enumerable || !('value' in descriptor)) fail(`${path}[${i}]`)
      json(descriptor.value, `${path}[${i}]`, ancestors)
    }
  } else {
    object(value, path)
    for (const key of Reflect.ownKeys(value)) {
      if (typeof key !== 'string') fail(path)
      const descriptor = Object.getOwnPropertyDescriptor(value, key)!
      if (!descriptor.enumerable || !('value' in descriptor)) fail(`${path}.${key}`)
      json(descriptor.value, `${path}.${key}`, ancestors)
    }
  }
  ancestors.delete(value)
}

function record(value: unknown, path: string, kind: 'note' | 'card' | 'deck' | 'review'): void {
  const common = ['id', 'schemaVersion']
  const required = {
    note: ['targetText', 'meaning', 'deckId', 'tags'],
    card: ['noteId', 'type'],
    deck: ['name', 'targetLanguageCode', 'baseLanguageCode'],
    review: ['cardId', 'timestamp', 'grade'],
  }[kind]
  fields(value, path, [...common, ...required], kind === 'note' ? ['context', 'source', 'grammar'] : kind === 'review' ? ['elapsedTimeMs'] : kind === 'deck' ? ['cardTypes', 'description'] : kind === 'card' ? ['form'] : [])
  text(value.id, `${path}.id`, true)
  if (value.schemaVersion !== (kind === 'review' ? 1 : 2)) fail(`${path}.schemaVersion`)
  if (kind === 'note') {
    if ('grammar' in value && !validGrammar(value.grammar)) fail(`${path}.grammar`)
    for (const key of ['targetText', 'meaning', 'deckId']) text(value[key], `${path}.${key}`)
    for (const key of ['context', 'source']) if (Object.prototype.hasOwnProperty.call(value, key)) text(value[key], `${path}.${key}`)
    if (!Array.isArray(value.tags)) fail(`${path}.tags`)
    value.tags.forEach((tag, i) => text(tag, `${path}.tags[${i}]`))
  } else if (kind === 'card') {
    text(value.noteId, `${path}.noteId`, true)
    if (!validFormCard(value)) fail(`${path}.${'form' in value ? 'form' : 'type'}`)
  } else if (kind === 'deck') {
    text(value.name, `${path}.name`)
    text(value.targetLanguageCode, `${path}.targetLanguageCode`)
    text(value.baseLanguageCode, `${path}.baseLanguageCode`)
    if ('description' in value && !validDeckDescription(value.description)) fail(path + '.description')
    if ('cardTypes' in value && !validDefaultCardTypes(value.cardTypes)) fail(`${path}.cardTypes`)
  } else {
    text(value.cardId, `${path}.cardId`, true)
    timestamp(value.timestamp, `${path}.timestamp`)
    if (!['again', 'hard', 'good', 'easy'].includes(value.grade as string)) fail(`${path}.grade`)
    if (Object.prototype.hasOwnProperty.call(value, 'elapsedTimeMs') && (typeof value.elapsedTimeMs !== 'number' || value.elapsedTimeMs < 0)) fail(`${path}.elapsedTimeMs`)
  }
}

export function validateJsonBackup(value: unknown): asserts value is JsonBackup {
  json(value, '$')
  object(value, '$')
  if (value.version !== 1 && value.version !== 2) fail('$.version')
  const mixed = value.version === 2
  fields(value, '$', ['version', 'events', 'settings', ...(mixed ? ['settingsHistory'] : [])], mixed ? ['savedLexemes'] : [])
  if ('savedLexemes' in value) {
    if (!Array.isArray(value.savedLexemes)) fail('$.savedLexemes')
    const ids = new Set<string>()
    value.savedLexemes.forEach((item: unknown, i: number) => {
      const path = `$.savedLexemes[${i}]`
      fields(item, path, ['version', 'inLexicon', 'lexeme'])
      if (!validLexiconVersion(item.version)) fail(`${path}.version`)
      if (typeof item.inLexicon !== 'boolean') fail(`${path}.inLexicon`)
      const word = item.lexeme
      object(word, `${path}.lexeme`)
      if (!validLexemeId(word.id) || !validLexeme(word, word.id.split(':')[0]!) || ids.has(word.id)) fail(`${path}.lexeme`)
      ids.add(word.id)
    })
  }
  if (mixed) {
    const history = value.settingsHistory
    fields(history, '$.settingsHistory', ['version', 'records'])
    version(history.version, '$.settingsHistory.version')
    if (!Array.isArray(history.records)) fail('$.settingsHistory.records')
    history.records.forEach((item: unknown, i: number) => {
      const path = `$.settingsHistory.records[${i}]`
      fields(item, path, ['id', 'timestamp', 'kind', 'data'])
      text(item.id, `${path}.id`, true)
      timestamp(item.timestamp, `${path}.timestamp`)
      if (item.kind !== 'entry' && item.kind !== 'decision') fail(`${path}.kind`)
    })
  }
  object(value.settings, '$.settings')
  if (!Array.isArray(value.events)) fail('$.events')
  value.events.forEach((event: unknown, i: number) => {
    const path = `$.events[${i}]`
    object(event, path)
    const payloads: Record<string, string> = { filterSaved: 'filter', filterDeleted: 'filter', noteAdded: 'note', noteEdited: 'note', noteDeleted: 'noteId', noteLinked: 'noteId', noteUnlinked: 'noteId', noteLinkDeclined: 'noteId', cardAdded: 'card', formChoiceChanged: 'cardId', cardReviewed: 'review', reviewUndone: 'reviewEventId', deckChanged: 'deck', deckDeleted: 'deckId', deckSeparated: 'deckId' }
    const payload = typeof event.type === 'string' && Object.prototype.hasOwnProperty.call(payloads, event.type) ? payloads[event.type] : undefined
    if (!payload) fail(`${path}.type`)
    const extra = event.type === 'noteLinked' ? ['lexemeId', 'side', 'via'] : []
    if (event.type === 'deckSeparated') {
      if (event.schemaVersion !== 2) fail(`${path}.schemaVersion`)
      for (const key of ['eventId', 'newDeckId']) text(event[key], `${path}.${key}`, true)
      extra.push('eventId', 'newDeckId')
    }
    if (event.type === 'formChoiceChanged') {
      if (event.schemaVersion !== 2 || typeof event.requested !== 'boolean') fail(`${path}.requested`)
      extra.push('requested')
    }
    if (mixed && event.schemaVersion === 2) {
      extra.push('parentIds')
      if (!Array.isArray(event.parentIds)) fail(`${path}.parentIds`)
      event.parentIds.forEach((id: unknown, j: number) => text(id, `${path}.parentIds[${j}]`, true))
      if (event.type !== 'cardReviewed') {
        extra.push('reportedAt')
        timestamp(event.reportedAt, `${path}.reportedAt`)
      }
    } else version(event.schemaVersion, `${path}.schemaVersion`)
    fields(event, path, ['id', 'schemaVersion', 'timestamp', 'type', payload, ...extra])
    if (event.type === 'noteLinked') {
      if (!validLexemeId(event.lexemeId)) fail(`${path}.lexemeId`)
      if (event.side !== 'target') fail(`${path}.side`)
      if (event.via !== 'person' && event.via !== 'import') fail(`${path}.via`)
    }
    text(event.id, `${path}.id`, true)
    timestamp(event.timestamp, `${path}.timestamp`)
    if (payload === 'filter') {
      if (event.schemaVersion !== 2 || !validFilter(event.filter)) fail(path + '.filter')
    } else if (payload === 'cardId' || payload === 'deckId' || payload === 'noteId' || payload === 'reviewEventId') text(event[payload], `${path}.${payload}`, true)
    else record(event[payload], `${path}.${payload}`, payload as 'note' | 'card' | 'deck' | 'review')
  })
}

// JSON.parse accepts duplicate keys, losing earlier values. Scan valid JSON first.
export function rejectDuplicateKeys(source: string): void {
  let pos = 0
  const whitespace = () => { while (/\s/.test(source[pos] ?? '') && pos < source.length) pos++ }
  function string(): string {
    const start = pos++
    while (source[pos] !== '"') {
      if (source[pos] === '\\') pos++
      pos++
    }
    pos++
    return JSON.parse(source.slice(start, pos)) as string
  }
  function value(): void {
    whitespace()
    if (source[pos] === '{') {
      pos++
      whitespace()
      const keys = new Set<string>()
      while (source[pos] !== '}') {
        const key = string()
        if (keys.has(key)) fail('duplicate key')
        keys.add(key)
        whitespace(); pos++; value(); whitespace()
        if (source[pos] !== ',') break
        pos++; whitespace()
      }
      pos++
    } else if (source[pos] === '[') {
      pos++; whitespace()
      while (source[pos] !== ']') {
        value(); whitespace()
        if (source[pos] !== ',') break
        pos++; whitespace()
      }
      pos++
    } else if (source[pos] === '"') string()
    else while (pos < source.length && !/[\s,\]}]/.test(source[pos]!)) pos++
  }
  value()
}

/**
 * Serialize events in their supplied order and settings as a version-2 backup.
 * Throws on unsupported structures or non-JSON values rather than dropping them.
 * Does not access storage or verify event references or replayability.
 */
export function writeJsonBackup(events: readonly Event[], settings: Settings, settingsHistory: SettingsHistory = { version: 1, records: [] }, savedLexemes: readonly SavedLexeme[] = []): string {
  const backup: JsonBackup = { version: 2, events, settings, settingsHistory, savedLexemes }
  validateJsonBackup(backup)
  return JSON.stringify(backup)
}

/**
 * Parse a version-1 or version-2 backup, rejecting duplicate keys, unknown structural fields,
 * unsupported versions and malformed values. Arbitrary settings
 * remain opaque. Does not modify storage or verify references or replayability;
 * callers must arrange safe, atomic restoration themselves. JSON numbers use
 * JavaScript number precision. Invalid JSON throws SyntaxError; format faults throw
 * BackupFormatError with the path of the first invalid value, the event count when
 * `events` is an array, and the version number when only the version is unsupported.
 */
export function readJsonBackup(source: string): JsonBackup {
  const value: unknown = JSON.parse(source)
  try {
    rejectDuplicateKeys(source)
    validateJsonBackup(value)
  } catch (error) {
    if (error instanceof BackupFormatError && value !== null && typeof value === 'object') {
      const { events, version } = value as Record<string, unknown>
      if (Array.isArray(events)) error.eventCount = events.length
      if (error.path === '$.version' && typeof version === 'number') error.unsupportedVersion = version
    }
    throw error
  }
  return value
}