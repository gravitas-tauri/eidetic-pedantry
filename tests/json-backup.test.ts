import { describe, expect, it } from 'vitest'
import type { Event } from '../src/core/events'
import type { Settings } from '../src/core/storage'
import { readJsonBackup, writeJsonBackup } from '../src/infra/importExport/json'

const timestamp = '2026-01-01T00:00:00.000Z'
const base = { schemaVersion: 1 as const, timestamp }
const note = { id: 'n', schemaVersion: 1, front: 'bonjour', back: 'hello', languageCode: 'fr', tags: ['greeting'], context: '', source: 'book' }
const state = { scheduler: 'other-scheduler', data: { nested: [null, true, 1, 'x'], '__proto__': null } }
const events: Event[] = [
  { ...base, id: '7', type: 'reviewUndone', reviewEventId: '4' },
  { ...base, id: '1', type: 'noteAdded', note },
  { ...base, id: '2', type: 'noteEdited', note: { ...note, front: 'salut' } },
  { ...base, id: '3', type: 'cardAdded', card: { id: 'c', schemaVersion: 1, noteId: 'n', deckId: 'd', type: 'cloze', schedulingState: state } },
  { ...base, id: '4', type: 'cardReviewed', review: { id: 'r', schemaVersion: 1, cardId: 'c', timestamp, grade: 'good', stateBefore: state, stateAfter: state, elapsedTimeMs: 42 } },
  { ...base, id: '5', type: 'deckChanged', deck: { id: 'd', schemaVersion: 1, name: 'French', languageCode: 'fr' } },
  { ...base, id: '6', type: 'noteDeleted', noteId: 'n' },
]
const settings: Settings = { theme: 'dark', nested: { array: [1, false, null, { custom: '✓' }] } }

describe('JSON backup', () => {
  it('round-trips every event kind, history order, snapshots and arbitrary settings', () => {
    const original = structuredClone({ events, settings })
    const decoded = readJsonBackup(writeJsonBackup(events, settings))
    expect(decoded).toEqual({ version: 1, ...original })
    expect({ events, settings }).toEqual(original)
    expect(readJsonBackup(writeJsonBackup([], {}))).toEqual({ version: 1, events: [], settings: {} })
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
      [['events', '2', 'note', 'front'], undefined],
      [['events', '3', 'card', 'type'], 'future'],
      [['events', '3', 'card', 'schedulingState', 'extra'], 1],
      [['events', '4', 'review', 'grade'], 'unknown'],
      [['events', '4', 'review', 'stateAfter', 'scheduler'], 1],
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