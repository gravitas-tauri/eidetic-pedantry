import { expect, it } from 'vitest'
import { canonicalPayloadBytes, readSyncEnvelope, writeSyncEnvelope, type SyncEnvelope } from '../src/infra/importExport/sync'
import { makeDeckEvent, makeLexeme } from './fixtures'

const events = [makeDeckEvent({}, 'b'), makeDeckEvent({}, 'a'), makeDeckEvent({}, 'z', '2019-01-01T00:00:00.000Z')]
const records = events.map(({ id, timestamp }) => ({ id, timestamp, kind: 'entry' as const, data: {} }))
const savedLexemes = ['zoo', 'oasis'].map(lemma => ({ lexeme: makeLexeme({ lemma }), version: '2026-10-01', inLexicon: false }))
const copy: SyncEnvelope = {
  version: 1, installationId: 'phone', publicationId: 'first',
  payload: {
    version: 2, events, settingsHistory: { version: 1, records }, savedLexemes,
    settings: { custom: [{ z: 'été', a: true }, 2, 1] },
  },
}

it('produces identical UTF-8 histories across three orders and repeated records (example 24)', () => {
  const original = structuredClone(copy)
  const bytes = canonicalPayloadBytes(copy.payload)
  const text = writeSyncEnvelope(copy)
  const decoded = readSyncEnvelope(text)
  expect(decoded.payload.events.map(event => event.id)).toEqual(['z', 'a', 'b'])
  expect(decoded.payload.settingsHistory.records.map(record => record.id)).toEqual(['z', 'a', 'b'])
  expect(decoded.payload.savedLexemes).toEqual([...savedLexemes].reverse())
  expect(decoded.payload.settings).toEqual(copy.payload.settings)
  expect(new TextDecoder().decode(bytes)).toContain('"custom":[{"a":true,"z":"été"},2,1]')
  for (const order of [[0, 1, 2], [2, 1, 0], [1, 2, 0, 1]]) {
    const payload = {
      ...copy.payload, events: order.map(i => events[i]!), savedLexemes: [...savedLexemes].reverse(),
      settingsHistory: { version: 1 as const, records: order.map(i => records[i]!) },
      settings: { custom: [{ a: true, z: 'été' }, 2, 1] },
    }
    expect(writeSyncEnvelope({ ...copy, payload })).toBe(text)
    const other = readSyncEnvelope(JSON.stringify({ ...copy, installationId: 'tablet', publicationId: 'second', payload }))
    expect(other.payload).toEqual(decoded.payload)
    expect(canonicalPayloadBytes(other.payload)).toEqual(bytes)
  }
  expect(copy).toEqual(original)
})

it('rejects unsupported, ambiguous and incomplete copies', () => {
  for (const change of [
    { version: 2 }, { installationId: ' ' }, { publicationId: null }, { extra: true },
    { payload: { version: 1, events: [], settings: {} } },
    { payload: { ...copy.payload, version: 3 } },
    { payload: { ...copy.payload, savedLexemes: undefined } },
    { payload: { ...copy.payload, events: [{}] } },
    { payload: { ...copy.payload, events: [...events, makeDeckEvent({ name: 'Other' }, 'a')] } },
  ]) expect(() => readSyncEnvelope(JSON.stringify({ ...copy, ...change }))).toThrow()
  const text = writeSyncEnvelope(copy)
  expect(() => readSyncEnvelope(text.replace('"custom":', '"custom":0,"custom":'))).toThrow('duplicate key')
  expect(() => writeSyncEnvelope({ ...copy, publicationId: '' })).toThrow()
})
