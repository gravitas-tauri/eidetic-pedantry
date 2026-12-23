import { describe, expect, it } from 'vitest'
import type { Event } from '../src/core/events'
import type { Settings } from '../src/core/storage'
import { readJsonBackup, writeJsonBackup } from '../src/infra/importExport/json'

const timestamp = '2026-01-01T00:00:00.000Z'
const base = { schemaVersion: 1 as const, timestamp }
const note = { id: 'n', schemaVersion: 2, targetText: 'bonjour', meaning: 'hello', deckId: 'default', tags: ['greeting'], context: '', source: 'book' }
const events: Event[] = [
  { ...base, id: '7', type: 'reviewUndone', reviewEventId: '4' },
  { ...base, id: '1', type: 'noteAdded', note },
  { ...base, id: '2', type: 'noteEdited', note: { ...note, targetText: 'salut' } },
  { ...base, id: '3', type: 'cardAdded', card: { id: 'c', schemaVersion: 2, noteId: 'n', type: 'cloze' } },
  { ...base, id: '4', type: 'cardReviewed', review: { id: 'r', schemaVersion: 1, cardId: 'c', timestamp, grade: 'good', elapsedTimeMs: 42 } },
  { ...base, id: '5', type: 'deckChanged', deck: { id: 'd', schemaVersion: 2, name: 'French', baseLanguageCode: 'en', targetLanguageCode: 'fr' } },
  { ...base, id: '6', type: 'noteDeleted', noteId: 'n' },
]
const settings: Settings = { theme: 'dark', nested: { array: [1, false, null, { custom: '✓' }] } }

describe('JSON backup', () => {
  it('round-trips deck card defaults and card visibility', () => {
    const deckEvents: Event[] = [{ ...base, id: 'deck', type: 'deckChanged', deck: { id: 'default', schemaVersion: 2, name: 'Default', baseLanguageCode: 'en', targetLanguageCode: 'fr', cardTypes: ['recognition', 'production'] } }]
    const visibility = { 'cardVisibility:production-card': 'suspended' }
    const backup = readJsonBackup(writeJsonBackup(deckEvents, visibility))
    expect(backup.events).toEqual(deckEvents)
    expect(backup.settings).toEqual(visibility)
  })
  it('round-trips every event kind, history order and arbitrary settings', () => {
    const original = structuredClone({ events, settings })
    const decoded = readJsonBackup(writeJsonBackup(events, settings))
    expect(decoded).toEqual({ version: 2, savedLexemes: [], settingsHistory: { version: 1, records: [] }, ...original })
    expect({ events, settings }).toEqual(original)
    expect(readJsonBackup(writeJsonBackup([], {}))).toEqual({ version: 2, savedLexemes: [], settingsHistory: { version: 1, records: [] }, events: [], settings: {} })
  })

  it('rejects malformed JSON, duplicate keys and unsupported envelope data', () => {
    for (const input of ['', '{', 'null', '[]', '{"version":2,"events":[],"settings":{}}', '{"version":1,"events":[],"settings":{},"extra":1}', '{"version":1,"events":[],"settings":{"a":1,"\\u0061":2}}']) {
      expect(() => readJsonBackup(input)).toThrow()
    }
  })

  it('rejects malformed or unknown nested fields and event variants', () => {
    const invalid: [string[], unknown][] = [
      [['events', '0', 'type'], 'future'],
      [['events', '0', 'schemaVersion'], 2],
      [['events', '0', 'timestamp'], '2026-02-30T00:00:00.000Z'],
      [['events', '1', 'note', 'tags'], ['ok', 1]],
      [['events', '1', 'note', 'future'], true],
      [['events', '2', 'note', 'targetText'], undefined],
      [['events', '3', 'card', 'type'], 'future'],
      [['events', '4', 'review', 'grade'], 'unknown'],
      [['events', '4', 'review', 'elapsedTimeMs'], -1],
      [['events', '5', 'deck', 'schemaVersion'], 3],
      [['events', '6', 'noteId'], ''],
      [['settings'], []],
    ]
    for (const [path, value] of invalid) {
      const backup = JSON.parse(writeJsonBackup(events, settings))
      let target: Record<string, unknown> = backup
      for (const key of path.slice(0, -1)) target = target[key] as Record<string, unknown>
      if (value === undefined) delete target[path[path.length - 1]!]
      else target[path[path.length - 1]!] = value
      expect(() => readJsonBackup(JSON.stringify(backup))).toThrow()
      expect(() => writeJsonBackup(backup.events, backup.settings)).toThrow()
    }
  })

  it('refuses values JSON would silently change or omit', () => {
    const cyclic: Record<string, unknown> = {}; cyclic.self = cyclic
    const sparse = Array(1)
    for (const value of [undefined, NaN, Infinity, -0, 1n, () => {}, new Date(), cyclic, sparse, { x: undefined }]) {
      expect(() => writeJsonBackup([], { value } as Settings)).toThrow()
    }
    expect(() => readJsonBackup('{"version":1,"events":[],"settings":{"x":1e999}}')).toThrow()
  })
})