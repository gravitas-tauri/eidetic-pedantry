import { expect, it } from 'vitest'
import { mergeSettings, recordSettings, withLegacy } from '../src/core/storage/history'
import { defaultPreferences } from '../src/core/preferences'
import { readJsonBackup, writeJsonBackup } from '../src/infra/importExport/json'
import { expectationOf, planRestore } from '../src/core/restore'
import { createMemoryStorage } from '../src/infra/storage/memory'
import { scheduler } from './restore-fixtures'

const now = '2026-01-01T00:00:00.000Z'
const future = '2099-01-01T00:00:00.000Z'
function source(prefix: string, time = now) {
  let index = 0
  return { now: () => time, generate: () => prefix + ++index }
}
const a = { studySession: { size: 12, minimumNew: 3 } }
const b = { studySession: { size: 15, minimumNew: 2 } }
const roots = recordSettings([], {}, {}, source('root')).records
const left = recordSettings(roots, {}, a, source('left')).records
const right = recordSettings(roots, {}, b, source('right', future)).records

it('retains independent defaults, merges fields independently and accepts extensions', () => {
  expect(roots).toHaveLength(5)
  const first = recordSettings(roots, {}, { preferences: { ...defaultPreferences(), theme: 'dark' } }, source('first'))
  const second = recordSettings([], {}, { preferences: { ...defaultPreferences(), strictness: 'strict' } }, source('second'))
  const result = mergeSettings([...first.records, ...second.records], {})
  expect(result.conflicts).toEqual([])
  expect(result.settings.preferences).toEqual({ ...defaultPreferences(), strictness: 'strict', theme: 'dark' })
  expect(mergeSettings([...roots, ...left], {}).settings).toEqual(a)
})

it('compares nested properties independently of order and retains the later equal choice', () => {
  const equal = recordSettings(roots, {}, { studySession: { minimumNew: 3, size: 12 } }, source('equal', future))
  const records = [...left, ...equal.records]
  expect(mergeSettings(records, {}).conflicts).toEqual([])
  const edited = recordSettings(records, a, b, source('edit'))
  expect(edited.records[edited.records.length - 1]?.timestamp).toBe('2099-01-01T00:00:00.001Z')
})

it('records a later choice without copying it and advances an earlier or tied choice', () => {
  const later = mergeSettings([...left, ...right], {}, ['right1'], source('decision'))
  expect(later.decisions.map(item => item.kind)).toEqual(['decision'])
  expect(later.settings).toEqual(b)
  for (const time of [now, future]) {
    const branch = recordSettings(roots, {}, b, source('other', time))
    const combined = [...left, ...branch.records]
    const result = mergeSettings(combined, {}, ['left1'], source('decision'))
    expect(result.decisions.map(item => item.kind)).toEqual(['entry', 'decision'])
    expect(result.decisions[0]?.timestamp).toBe(new Date(Date.parse(branch.records[branch.records.length - 1]!.timestamp) + 1).toISOString())
    const replay = mergeSettings([...combined, ...result.decisions, ...branch.records], {})
    expect(replay.settings).toEqual(a)
    expect(replay.conflicts).toEqual([])
  }
})

it('round trips a decision against a plain backup and never asks twice', async () => {
  const storage = createMemoryStorage(scheduler)
  await storage.writeSettings(a)
  const backup = { version: 1, events: [], settings: b }
  const check = planRestore({ events: [], settings: a, settingsHistory: await storage.readSettingsHistory() }, backup, scheduler)
  if (!check.ok) throw new Error('Invalid plan')
  const id = withLegacy([], b)[0]!.id
  await storage.restoreBackup(backup, expectationOf(check.plan, [id]))
  const restored = readJsonBackup(writeJsonBackup([], await storage.readSettings(), await storage.readSettingsHistory()))
  expect(restored.settings).toEqual(b)
  expect(planRestore(restored, backup, scheduler)).toMatchObject({ ok: true, plan: { conflicts: [], history: [] } })
})

it('rejects a contradictory snapshot and missing parents before writing', () => {
  for (const records of [left, left.slice(-1)]) {
    const check = planRestore({ events: [], settings: {} }, { events: [], settings: b, settingsHistory: { version: 1, records } }, scheduler)
    expect(check).toEqual({ ok: false, problem: { kind: 'historyConflict' } })
  }
})

it('recognises a migrated setting in an old backup after a subsequent edit', () => {
  const migrated = recordSettings([], a, a, source('install'))
  const edited = recordSettings(migrated.records, a, b, source('later'))
  const check = planRestore({ events: [], settings: b, settingsHistory: edited },
    { events: [], settings: a, version: 1 }, scheduler)
  expect(check).toMatchObject({ ok: true, plan: { conflicts: [], history: [] } })
})

it('offers the latest representative of each distinct value across three branches', () => {
  const equal = recordSettings(roots, {}, { studySession: { minimumNew: 3, size: 12 } }, source('equal', future))
  const combined = [...left, ...right, ...equal.records]
  const conflict = mergeSettings(combined, {}).conflicts[0]!
  expect(conflict.options.map(option => option.id)).toEqual(['equal1', 'right1'])
  const result = mergeSettings(combined, {}, ['equal1'], source('choice'))
  expect(mergeSettings([...combined, ...result.decisions], {}).conflicts).toEqual([])
})
