import 'fake-indexeddb/auto'
import { describe, expect, it } from 'vitest'
import { defaultPreferences } from '../src/core/preferences'
import { expectationOf, planRestore } from '../src/core/restore'
import type { Settings } from '../src/core/storage'
import { recordSettings } from '../src/core/storage/history'
import { planMerge, type PortableHistory } from '../src/core/sync'
import { readJsonBackup, writeJsonBackup } from '../src/infra/importExport/json'
import { canonicalPayloadBytes } from '../src/infra/importExport/sync'
import { createIndexedDbStorage } from '../src/infra/storage/indexeddb'
import { createMemoryStorage } from '../src/infra/storage/memory'
import { at, deck, noteWithCard, scheduler } from './restore-fixtures'

const key = 'cardVisibility:n-card'
const events = [deck('deck', 0), ...noteWithCard('n', 1)]
const buried = '2026-01-02T00:00:00.000Z'
const unused = {
  now: (): string => { throw new Error('No decision expected') },
  generate: (): string => { throw new Error('No decision expected') },
}

let sequence = 0
function plain(value?: string): PortableHistory {
  return { events, settings: value === undefined ? {} : { [key]: value }, settingsHistory: { version: 1, records: [] }, savedLexemes: [] }
}

/** Change the card on one device, at these minutes. */
function change(from: PortableHistory, ...steps: readonly (readonly [minute: number, value: string])[]): PortableHistory {
  return steps.reduce((history, [minute, value]) => {
    const settings: Settings = { ...history.settings, [key]: value }
    const sources = { now: () => at(minute), generate: () => `id-${++sequence}` }
    return { ...history, settings, settingsHistory: recordSettings(history.settingsHistory.records, history.settings, settings, sources) }
  }, from)
}

const text = (history: PortableHistory) => new TextDecoder().decode(canonicalPayloadBytes({ version: 2, ...history }))

/** Combine in every rotation and both directions. Never asks, and repeating it changes nothing. */
function combine(...histories: PortableHistory[]): PortableHistory {
  const merge = (order: PortableHistory[]) => {
    const plan = planMerge(order, scheduler, unused)
    if (plan.kind !== 'ready') throw new Error(`Unexpected ${plan.kind}`)
    return plan.history
  }
  const merged = merge(histories)
  for (let i = 0; i < histories.length; i++) {
    const order = [...histories.slice(i), ...histories.slice(0, i)]
    for (const each of [order, [...order].reverse(), [merged, order[0]!]]) expect(text(merge(each))).toBe(text(merged))
  }
  return merged
}
const state = (history: PortableHistory) => history.settings[key]

describe('combining card changes', () => {
  it('follows a suspension that was lifted after an exchange (example 57)', () => {
    const suspended = change(plain(), [5, 'suspended'])
    const resumed = change(suspended, [6, 'active'])
    expect(state(combine(suspended, resumed))).toBe('active')
    // Even if the clock moved back.
    expect(state(combine(suspended, change(suspended, [2, 'active'])))).toBe('active')
  })

  it.each([[5, 6], [6, 5]])('keeps a suspension at minute %i over a burial at minute %i (example 58)', (suspend, bury) => {
    expect(state(combine(change(plain(), [suspend, 'suspended']), change(plain(), [bury, buried])))).toBe('suspended')
  })

  it('applies the later of a suspension and a reactivation (example 59)', () => {
    const laptop = change(plain(), [4, 'suspended'])
    expect(state(combine(change(plain(), [5, 'suspended']), change(laptop, [6, 'active'])))).toBe('active')
    expect(state(combine(change(plain(), [7, 'suspended']), change(laptop, [6, 'active'])))).toBe('suspended')
  })

  it('applies the later of a burial and a reactivation (example 60)', () => {
    const shared = change(plain(), [3, buried])
    const next = '2026-01-03T00:00:00.000Z'
    expect(state(combine(change(shared, [5, next]), change(shared, [6, 'active'])))).toBe('active')
    expect(state(combine(change(shared, [7, next]), change(shared, [6, 'active'])))).toBe(next)
  })

  it('applies three competing changes in order of time', () => {
    const three = (suspend: number, resume: number, bury: number) => state(combine(
      change(plain(), [suspend, 'suspended']), change(plain(), [1, 'suspended'], [resume, 'active']), change(plain(), [bury, buried])))
    expect(three(5, 6, 7)).toBe(buried)
    expect(three(5, 7, 6)).toBe('active')
    expect(three(7, 5, 6)).toBe('suspended')
    expect(three(6, 5, 7)).toBe('suspended')
  })

  it('ignores a suspension that was already replaced', () => {
    const phone = change(plain(), [5, 'suspended'], [6, 'active'])
    expect(state(combine(phone, change(plain(), [7, buried])))).toBe(buried)
  })

  it('settles a change after combining against everything combined', () => {
    const merged = combine(change(plain(), [5, 'suspended']), change(plain(), [9, buried]))
    const resumed = change(merged, [2, 'active'])
    expect(state(combine(resumed, merged))).toBe('active')
  })

  it('keeps a state without a time until any change is recorded (example 61)', () => {
    const old = plain('suspended')
    expect(state(combine(old, plain(), plain('active'), plain(buried)))).toBe('suspended')
    expect(state(combine(plain(buried), plain('2026-01-05T00:00:00.000Z'), plain('active')))).toBe('2026-01-05T00:00:00.000Z')
    expect(state(combine(old, change(old, [5, 'active'])))).toBe('active')
    expect(state(combine(old, change(plain(), [5, buried])))).toBe(buried)
  })

  it('leaves choices about other settings standing', () => {
    const theme = (history: PortableHistory, prefix: string, ...values: ('dark' | 'light')[]) => values.reduce((current, value, i) => {
      const settings = { ...current.settings, preferences: { ...defaultPreferences(), theme: value } }
      return { ...current, settings, settingsHistory: recordSettings(current.settingsHistory.records, current.settings, settings, { now: () => at(5 + i), generate: () => `${prefix}-${++sequence}` }) }
    }, history)
    const phone = theme(plain(), 'phone', 'dark')
    const laptop = theme(plain(), 'laptop', 'dark', 'light')
    const question = planMerge([phone, laptop], scheduler, unused)
    if (question.kind !== 'choices') throw new Error('Expected a choice')
    const choices = { basis: question.basis, optionIds: [question.conflicts[0]!.options[0]!.id] }
    const answered = planMerge([phone, change(laptop, [8, 'suspended'])], scheduler, { now: () => at(9), generate: () => `decision-${++sequence}` }, choices)
    expect(answered).toMatchObject({ kind: 'ready', history: { settings: { [key]: 'suspended', preferences: { theme: 'dark' } } } })
  })
})

describe('storage', () => {
  const adapters = [
    ['memory', async () => ({ storage: createMemoryStorage(scheduler), close() {} })],
    ['IndexedDB', async () => {
      const storage = await createIndexedDbStorage(scheduler, `visibility-${++sequence}`)
      return { storage, close: () => storage.close() }
    }],
  ] as const

  it.each(adapters)('records each %s change once, after the one it replaces', async (_, open) => {
    const { storage, close } = await open()
    try {
      for (const value of ['suspended', 'suspended', buried, 'active']) await storage.updateSetting({ key, value })
      const records = (await storage.readSettingsHistory()).records.map(({ id, data }) => ({ id, ...data as { key: string, value: string, parents: string[], reportedAt: string } }))
        .filter(record => record.key === key)
      expect(records.map(({ value, parents }) => [value, parents])).toEqual([['suspended', []], ['active', [records[0]!.id]]])
      expect(records.every(({ reportedAt }) => Math.abs(Date.parse(reportedAt) - Date.now()) < 60_000)).toBe(true)
    } finally { close() }
  })

  it.each(adapters)('restores changes to %s by time, and plain states only where there is none', async (_, open) => {
    const { storage, close } = await open()
    const restore = async (backup: PortableHistory | { version: 1, events: [], settings: Settings }) => {
      const source = 'version' in backup ? backup : readJsonBackup(writeJsonBackup(backup.events, backup.settings, backup.settingsHistory))
      const check = planRestore({ events: await storage.readEvents(), ...await storage.readSettingsSnapshot!() }, source, scheduler)
      if (!check.ok) throw new Error('Unexpected problem')
      expect(check.plan.conflicts).toEqual([])
      await storage.restoreBackup(source, expectationOf(check.plan))
      return (await storage.readSettings())[key]
    }
    const old = (value: string) => ({ version: 1 as const, events: [] as [], settings: { [key]: value } })
    try {
      expect(await restore(old(buried))).toBe(buried)
      expect(await restore(old('suspended'))).toBe(buried)
      const suspended = change(plain(), [5, 'suspended'])
      expect(await restore(suspended)).toBe('suspended')
      await storage.updateSetting({ key, value: 'active' })
      expect(await restore(suspended)).toBe('active')
      expect(await restore(old('suspended'))).toBe('active')
      // Another device, whose clock is far ahead.
      const sources = { now: () => '2099-01-01T00:00:00.000Z', generate: () => `future-${++sequence}` }
      const settings = { [key]: 'suspended' }
      expect(await restore({ ...plain('suspended'), settingsHistory: recordSettings([], {}, settings, sources) })).toBe('suspended')
    } finally { close() }
  })

  it('rejects a recorded state that cannot be read', () => {
    const { settingsHistory: { records } } = change(plain(), [5, 'suspended'])
    const damaged = records.map(record => ({ ...record, data: { ...record.data as object, ...((record.data as { key: string }).key === key && { value: 'later' }) } }))
    expect(planMerge([plain(), { ...plain(), settingsHistory: { version: 1, records: damaged } }], scheduler, unused))
      .toMatchObject({ kind: 'problem', problem: { kind: 'settingsHistory', sources: [1] } })
  })
})
