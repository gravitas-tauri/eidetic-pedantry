import { describe, expect, it } from 'vitest'
import type { Event } from '../src/core/events'
import type { JsonValue } from '../src/core/model'
import { defaultPreferences, type Preferences } from '../src/core/preferences'
import { defaultPractice } from '../src/core/selection/practice'
import type { Settings } from '../src/core/storage'
import { recordSettings } from '../src/core/storage/history'
import { planMerge, type MergePlan, type PortableHistory, type SettingChoices } from '../src/core/sync'
import { canonicalPayloadBytes } from '../src/infra/importExport/sync'
import { makeLexeme } from './fixtures'
import { at, deck, noteWithCard, review, scheduler } from './restore-fixtures'

const base = [deck('deck', 0), ...noteWithCard('n', 1)]
const theme = (value: Preferences['theme'], rest: Partial<Preferences> = {}): Settings => ({ preferences: { ...defaultPreferences(), ...rest, theme: value } })

function source(prefix: string, minute = 0) {
  let index = 0
  return { now: () => at(minute), generate: () => `${prefix}${++index}` }
}

const unused = {
  now: (): string => { throw new Error('No decision expected') },
  generate: (): string => { throw new Error('No decision expected') },
}

/** Settings changed step by step on one installation, starting from its defaults. */
function installation(prefix: string, steps: readonly Settings[], minute: number, events: readonly Event[] = base): PortableHistory {
  let settings: Settings = {}
  let records = recordSettings([], {}, {}, source(`${prefix}-root`)).records
  steps.forEach((next, i) => {
    records = recordSettings(records, settings, next, source(`${prefix}-${i}-`, minute + i)).records
    settings = next
  })
  return { events, settings, settingsHistory: { version: 1, records }, savedLexemes: [] }
}

function plain(settings: Settings, events: readonly Event[] = []): PortableHistory {
  return { events, settings, settingsHistory: { version: 1, records: [] }, savedLexemes: [] }
}

function plan(histories: readonly PortableHistory[], choices?: SettingChoices, sources = unused) {
  return planMerge(histories, scheduler, sources, choices)
}

function ready(result: MergePlan): PortableHistory {
  if (result.kind !== 'ready') throw new Error(`Unexpected ${result.kind}`)
  return result.history
}

function asked(result: MergePlan) {
  if (result.kind !== 'choices') throw new Error(`Unexpected ${result.kind}`)
  return result
}

/** Choose these values, in the order the conflicts are shown. */
function choose(result: MergePlan, ...values: JsonValue[]): SettingChoices {
  const { basis, conflicts } = asked(result)
  return { basis, optionIds: conflicts.map(({ options }, i) => options.find(option => option.value === values[i])!.id) }
}

const text = (history: PortableHistory) => new TextDecoder().decode(canonicalPayloadBytes({ version: 2, ...history }))
const recordIds = (history: PortableHistory) => history.settingsHistory.records.map(record => record.id)

const phone = installation('phone', [theme('dark')], 5)
const laptop = installation('laptop', [theme('dark'), theme('light')], 5)

describe('independent changes', () => {
  it('combines a saved filter and a setting with their histories (example 13)', () => {
    const filter = { name: 'Verbs', practice: { ...defaultPractice(), objectives: ['recognition' as const, 'production' as const] } }
    const saved: Event = { id: 'filter', schemaVersion: 2, timestamp: at(4), reportedAt: at(4), parentIds: [], type: 'filterSaved', filter }
    const selecting = installation('phone', [], 0, [...base, saved])
    const history = ready(plan([selecting, phone]))
    expect(history.events).toContainEqual(saved)
    expect(history.settings).toEqual(theme('dark'))
    expect(recordIds(history).sort()).toEqual([...new Set([...recordIds(selecting), ...recordIds(phone)])].sort())
    expect(ready(plan([phone, selecting]))).toEqual(history)
  })

  it('combines different preferences and the study session', () => {
    const strict = installation('strict', [{ preferences: { ...defaultPreferences(), strictness: 'strict' } }], 6)
    const session = installation('session', [{ studySession: { size: 12, minimumNew: 3 } }], 7)
    expect(ready(plan([phone, strict, session])).settings).toEqual({ ...theme('dark', { strictness: 'strict' }), studySession: { size: 12, minimumNew: 3 } })
  })

  it('publishes identical bytes for three copies in any order, one twice, and repeats without change (example 24)', () => {
    const lexeme = { lexeme: makeLexeme({ lemma: 'oasis' }), version: '2026-10-01', inLexicon: true }
    const a = { ...phone, events: [...base, review('a', 'n', 6)], settings: { ...phone.settings, custom: { x: 1, y: 2 } } }
    const b = { ...installation('tablet', [{ studySession: { size: 12, minimumNew: 3 } }], 8), savedLexemes: [lexeme] }
    const c = plain({ custom: { y: 2, x: 1 } }, [...base, review('c', 'n', 6)])
    const before = structuredClone([a, b, c])
    const history = ready(plan([a, b, c]))
    expect(history.events.map(event => event.id)).toEqual(['deck', 'n-a', 'n-b', 'a', 'c'])
    expect(history.savedLexemes).toEqual([lexeme])
    expect(history.settings).toEqual({ ...theme('dark'), studySession: { size: 12, minimumNew: 3 }, custom: { x: 1, y: 2 } })
    for (const order of [[c, b, a], [b, a, c, b], [a, c, b], [history], [history, a, b, c]]) expect(text(ready(plan(order)))).toBe(text(history))
    expect([a, b, c]).toEqual(before)
  })

  it('accepts empty histories', () => {
    const empty = plain({})
    expect(ready(plan([]))).toEqual(empty)
    expect(ready(plan([empty, empty]))).toEqual(empty)
    expect(ready(plan([empty, phone])).settings).toEqual(phone.settings)
  })

  it('keeps settings one copy holds at their defaults', () => {
    const settings = { preferences: defaultPreferences(), studySession: { size: 10, minimumNew: 5 } }
    const untouched = { ...installation('tablet', [], 0), settings }
    expect(ready(plan([untouched, plain({})])).settings).toEqual(settings)
  })
})

describe('conflicting choices (example 14)', () => {
  it('asks without writing, in every order, until answered', () => {
    const before = structuredClone([phone, laptop])
    const first = asked(plan([phone, laptop]))
    expect(first.conflicts.map(({ key, options }) => [key, options.map(option => option.value)])).toEqual([['theme', ['dark', 'light']]])
    expect(plan([laptop, phone, laptop])).toEqual(first)
    expect(plan([phone, laptop])).toEqual(first)
    expect([phone, laptop]).toEqual(before)
  })

  it.each(['dark', 'light'] as const)('keeps both histories, records %s once and never asks again', value => {
    const history = ready(plan([phone, laptop], choose(plan([phone, laptop]), value), source('decision', 9)))
    expect(history.settings).toEqual(theme(value))
    const ids = recordIds(history)
    for (const id of [...recordIds(phone), ...recordIds(laptop)]) expect(ids).toContain(id)
    expect(history.settingsHistory.records.filter(record => record.kind === 'decision')).toHaveLength(1)
    // A retry after committing, then the other device's next exchange.
    for (const order of [[history, phone, laptop], [laptop, history], [phone, history]]) expect(text(ready(plan(order)))).toBe(text(history))
  })

  it('asks again if the settings histories changed or a choice is missing', () => {
    const choices = choose(plan([phone, laptop]), 'dark')
    const tablet = installation('tablet', [theme('dark'), theme('light')], 7)
    const fresh = asked(plan([phone, laptop, tablet], choices))
    expect(fresh.basis).not.toBe(choices.basis)
    expect(fresh.conflicts[0]!.options.map(option => option.id)).toEqual(['phone-0-1', 'tablet-1-1'])
    expect(plan([phone, laptop], { ...choices, optionIds: [] })).toEqual(plan([phone, laptop]))
    expect(plan([phone, laptop], { ...choices, optionIds: ['unknown'] })).toEqual(plan([phone, laptop]))
  })

  it('still accepts choices after a new review', () => {
    const choices = choose(plan([phone, laptop]), 'dark')
    const reviewed = { ...phone, events: [...base, review('late', 'n', 9)] }
    const history = ready(plan([reviewed, laptop], choices, source('decision', 9)))
    expect(history.settings).toEqual(theme('dark'))
    expect(history.events.map(event => event.id)).toContain('late')
  })

  it('needs every conflict answered together', () => {
    const a = installation('a', [theme('dark', { strictness: 'strict' })], 5)
    const b = installation('b', [theme('dark', { strictness: 'strict' }), theme('light')], 5)
    const result = plan([a, b])
    expect(asked(result).conflicts.map(conflict => conflict.key)).toEqual(['strictness', 'theme'])
    const choices = choose(result, 'strict', 'light')
    expect(plan([a, b], { ...choices, optionIds: choices.optionIds.slice(0, 1) })).toEqual(result)
    expect(ready(plan([a, b], choices, source('decision', 9))).settings).toEqual(theme('light', { strictness: 'strict' }))
  })

  it('reconciles different decisions made on two devices, but not matching ones', () => {
    const question = plan([phone, laptop])
    const decide = (value: string, prefix: string) => ready(plan([phone, laptop], choose(question, value), source(prefix, 9)))
    const dark = decide('dark', 'one')
    const light = decide('light', 'two')
    const again = plan([dark, light])
    const agreed = ready(plan([dark, light], choose(again, 'light'), source('three', 10)))
    expect(agreed.settings).toEqual(theme('light'))
    expect(text(ready(plan([light, agreed, dark])))).toBe(text(agreed))
    expect(ready(plan([dark, decide('dark', 'four')])).settings).toEqual(theme('dark'))
  })
})

describe('problems', () => {
  const lexeme = (inLexicon: boolean) => [{ lexeme: makeLexeme({ lemma: 'oasis' }), version: '2026-10-01', inLexicon }]

  it('reports each kind of problem before asking for a choice', () => {
    const conflicting = [phone, laptop]
    expect(plan([...conflicting, plain({}, [review('orphan', 'n', 5)])])).toMatchObject({
      kind: 'problem', problem: { kind: 'events', problem: { kind: 'source', source: 2 } },
    })
    expect(plan([{ ...phone, savedLexemes: lexeme(true) }, { ...laptop, savedLexemes: lexeme(false) }])).toMatchObject({
      kind: 'problem', problem: { kind: 'savedLexemes', conflicts: [{ sources: [0, 1] }] },
    })
    expect(plan([...conflicting, plain({ custom: 1 }), plain({ custom: 2 })])).toEqual({
      kind: 'problem', problem: { kind: 'opaqueSettings', conflicts: [{ id: 'custom', sources: [2, 3] }] },
    })
  })

  it('identifies a history that contradicts its settings or lacks records', () => {
    const contradictory = { ...phone, settings: theme('light') }
    const incomplete = { ...phone, settingsHistory: { version: 1 as const, records: phone.settingsHistory.records.slice(-1) } }
    for (const damaged of [contradictory, incomplete]) {
      // Another copy holding the missing records must not hide the damage.
      expect(plan([phone, damaged])).toMatchObject({ kind: 'problem', problem: { kind: 'settingsHistory', sources: [1] } })
    }
  })

  it('identifies the copies that disagree about one record', () => {
    const records = phone.settingsHistory.records.map(record => record.id === 'phone-0-1' ? { ...record, timestamp: at(6) } : record)
    const changed = { ...phone, settingsHistory: { version: 1 as const, records } }
    expect(plan([phone, laptop, changed])).toMatchObject({
      kind: 'problem', problem: { kind: 'settingsHistory', sources: [0, 2], error: { reason: 'conflictingId', id: 'phone-0-1' } },
    })
  })

  it('stops if unreadable preferences would hide recorded changes', () => {
    const unread: Settings = { preferences: { theme: 'sepia' } }
    expect(ready(plan([plain(unread), plain({})])).settings).toEqual(unread)
    expect(plan([plain(unread), { ...phone, settings: unread }])).toMatchObject({ kind: 'problem', problem: { kind: 'settingsHistory', sources: [1] } })
    expect(plan([plain(unread), { ...phone, settings: {} }])).toMatchObject({ kind: 'problem', problem: { kind: 'settingsHistory', sources: [0, 1] } })
  })
})
