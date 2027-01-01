import { makeNote } from './fixtures'
import { describe, expect, it, vi } from 'vitest'
import type { Event } from '../src/core/events'
import { reduceEvents, ReplayError } from '../src/core/events'
import { BackupFormatError, expectationOf, planRestore, restoredSettings, verifyRestore } from '../src/core/restore'
import type { RestoreProblem } from '../src/core/restore'
import { readJsonBackup, writeJsonBackup } from '../src/infra/importExport/json'
import { describeFormatProblem, describeProblem, diagnoseBackupProblem } from '../src/modules/restore'
import { at, backupEvents, deck, noteWithCard, review, scheduler } from './restore-fixtures'

const device = (events: Event[], settings = {}) => ({ events, settings })

function plan(deviceEvents: Event[], backup: Event[], deviceSettings = {}, backupSettings = {}) {
  const check = planRestore(device(deviceEvents, deviceSettings), device(backup, backupSettings), scheduler)
  if (!check.ok) throw new Error(`Unexpected problem: ${check.problem.kind}`)
  return check.plan
}

function problem(deviceEvents: Event[], backup: Event[]): RestoreProblem {
  const check = planRestore(device(deviceEvents), device(backup), scheduler)
  if (check.ok) throw new Error('Expected a problem')
  return check.problem
}

describe('planRestore', () => {
  it('adds every backup event and missing setting alongside distinct device notes (J1)', () => {
    const local = [deck('d-deck', 0), ...noteWithCard('d0', 10), ...noteWithCard('d1', 11), ...noteWithCard('d2', 12)]
    const backup = backupEvents(5)
    const result = plan(local, backup, { theme: 'dark' }, { theme: 'light', goal: 20, language: 'fr' })
    expect(result).toMatchObject({ alreadyPresent: 0, notesBefore: 3, notesAfter: 8, settingKeys: ['goal', 'language'], keptSettings: 1, deviceEvents: 7 })
    expect(result.events).toEqual(backup)
    const merged = reduceEvents([...local, ...result.events], scheduler)
    expect(merged.reviews).toHaveLength(5)
    expect(restoredSettings({ theme: 'dark' }, { theme: 'light', goal: 20, language: 'fr' }, result.settingKeys)).toEqual({ theme: 'dark', goal: 20, language: 'fr' })
  })

  it('reproduces the backup exactly on an empty device', () => {
    const backup = backupEvents(3)
    const result = plan([], backup, {}, { goal: 20 })
    expect(reduceEvents(result.events, scheduler)).toEqual(reduceEvents(backup, scheduler))
    expect(result.settingKeys).toEqual(['goal'])
  })

  it('skips identical events already on the device and keeps backup order for the rest', () => {
    const backup = backupEvents(4)
    const result = plan(backup.slice(0, 7), backup)
    expect(result.alreadyPresent).toBe(7)
    expect(result.events.map(event => event.id)).toEqual(backup.slice(7).map(event => event.id))
  })

  it('keeps a note deleted on the device deleted', () => {
    const backup = backupEvents(2)
    const local = [...backup, { id: 'del', schemaVersion: 1 as const, timestamp: at(30), type: 'noteDeleted' as const, noteId: 'b0' }]
    const result = plan(local, backup)
    expect(result.events).toEqual([])
    expect(result.notesAfter).toBe(1)
  })

  it('keeps a device with legacy ID reuse readable and locates the conflict during restore', () => {
    const local = backupEvents(1)
    const later = noteWithCard('later', 5)
    const addition = later[1]!
    if (addition.type !== 'cardAdded') throw new Error('Expected card addition')
    addition.card.id = 'b0-card'
    local.push({ id: 'del', schemaVersion: 1, timestamp: at(4), type: 'noteDeleted', noteId: 'b0' }, ...later)

    expect(reduceEvents(local, scheduler).cards).toMatchObject([{ noteId: 'later' }])
    expect(problem(local, backupEvents(1, 'other'))).toMatchObject({
      kind: 'combined', reason: 'reusedCardId', device: { event: { id: 'later-b' } },
    })
  })

  describe('with a note deleted on one side', () => {
    const shared = backupEvents(1)
    const v2 = (id: string, minute: number) => ({ id, schemaVersion: 2 as const, timestamp: at(minute), reportedAt: at(minute), parentIds: ['b0-a'] })
    const gone = (id: string, minute: number): Event => ({ ...v2(id, minute), type: 'noteDeleted', noteId: 'b0' })
    const edit = (minute: number): Event => ({ ...v2('edit', minute), type: 'noteEdited', note: makeNote({ id: 'b0', targetText: 'secret', meaning: 'secret' }) })

    it.each([[5], [9]])('keeps it deleted after a later deletion or review (minute %i)', minute => {
      const local = [...shared, gone('gone', 7)]
      for (const event of [gone('again', minute), review('late', 'b0', minute)]) {
        const result = plan(local, [...shared, event])
        expect(result).toMatchObject({ events: [event], notesBefore: 0, notesAfter: 0 })
        const source = device([...shared, event])
        expect(verifyRestore(device(local), source, expectationOf(result), scheduler)).toMatchObject({ events: [event] })
      }
    })

    it.each([[5], [9]])('refuses a competing edit and names both events (minute %i)', minute => {
      const deleted = [...shared, gone('gone', 7)]
      const changed = [...shared, edit(minute)]
      const found = problem(deleted, changed)
      expect(found).toMatchObject({ kind: 'deletedNote', deletion: { source: 'device', index: 4, total: 5 }, edit: { source: 'backup', index: 4, total: 5 } })
      const { report, details } = describeProblem(found)
      expect(report).toMatch(/^A note was deleted by event 5 of 5 on this device \(note deleted, .+\) and changed by event 5 of 5 in the backup \(note edited, .+\)\. Restoring cannot choose between them\. Nothing was restored\.$/)
      expect(details).not.toContain('secret')
      expect(problem(changed, deleted)).toMatchObject({ kind: 'deletedNote', deletion: { source: 'backup' }, edit: { source: 'device' } })
      // The edit can arrive between the preview and the write.
      const expected = { ...expectationOf(plan(shared, changed)), deviceEvents: 5 }
      expect(verifyRestore(device(deleted), device(changed), expected, scheduler)).toBeNull()
    })

    it('accepts a decision that followed both, and a history that already held both', () => {
      const kept: Event = { ...v2('kept', 10), parentIds: ['gone', 'edit'], type: 'noteEdited', note: makeNote({ id: 'b0', meaning: 'kept' }) }
      expect(plan([...shared, gone('gone', 7)], [...shared, gone('gone', 7), edit(6), kept])).toMatchObject({ notesBefore: 0, notesAfter: 1 })
      const settled = [...shared, edit(6), gone('gone', 7)]
      expect(plan([], settled)).toMatchObject({ notesAfter: 0 })
      expect(plan(settled, backupEvents(1, 'other'))).toMatchObject({ notesAfter: 1 })
    })
  })

  it('offers settings alone when every event is present', () => {
    const backup = backupEvents(1)
    const result = plan(backup, backup, { theme: 'dark' }, { theme: 'light', goal: 1 })
    expect(result).toMatchObject({ events: [], settingKeys: ['goal'], keptSettings: 1 })
  })

  it('finds nothing new when everything is present', () => {
    const backup = backupEvents(1)
    expect(plan(backup, backup, { a: 1 }, { a: 2 })).toMatchObject({ events: [], settingKeys: [] })
  })

  it('locates a backup that cannot be rebuilt on its own (E4)', () => {
    const backup = [...backupEvents(1), review('orphan', 'missing', 40)]
    const found = problem([], backup)
    expect(found).toMatchObject({ kind: 'backup', reason: 'reviewMissingCard', backup: { index: 4, total: 5 } })
    expect(diagnoseBackupProblem(found as Extract<RestoreProblem, { kind: 'backup' }>)).toBe('Backup cannot be rebuilt: reviewMissingCard, review at event 5 of 5')
  })

  it('locates an event ID with different contents in both logs (E5)', () => {
    const backup = backupEvents(1)
    const changed = structuredClone(backup)
    if (changed[1]!.type === 'noteAdded') changed[1]!.note.targetText = 'changed'
    expect(problem(changed.slice(0, 2), backup)).toMatchObject({ kind: 'conflict', backup: { index: 1, total: 4 }, device: { index: 1, total: 2 } })
  })

  it('locates a combination that cannot be rebuilt (E6)', () => {
    const found = problem([deck('d-deck', 0, 'fr')], [deck('b-deck', 1, 'de')])
    expect(found).toMatchObject({ kind: 'combined', reason: 'deckLanguageChange', detail: { from: 'fr', to: 'de' }, backup: { index: 0, total: 1 } })
    expect(describeProblem(found).report).toMatch(/^In the backup, event 1 of 1 \(deck changed, .+, ID b-de…\): changes a deck language from French to German\.$/)
  })

  it('attributes a combination fault to the device when the event is only there', () => {
    const found = problem([deck('d-deck', 5, 'de')], [deck('b-deck', 1, 'fr')])
    expect(found).toMatchObject({ kind: 'combined', device: { index: 0 } })
    expect(describeProblem(found).report).toMatch(/^On this device, event 1 of 1 .*from French to German\.$/)
  })

  it('locates a review the scheduler rejects in the backup (E4)', () => {
    const rejecting = { ...scheduler, review: () => { throw new Error('Rejected') } }
    const check = planRestore(device([]), device(backupEvents(1)), rejecting)
    if (check.ok) throw new Error('Expected a rejected review')
    const found = check.problem
    expect(found).toMatchObject({ kind: 'backup', reason: 'reviewRejected', backup: { index: 3, total: 4 } })
    expect(describeProblem(found).report).toMatch(/^In the backup, event 4 of 4 \(review, .+, ID b0-r…\): is a review the scheduler cannot apply\.$/)
  })

  it('throws when the device log itself cannot be rebuilt', () => {
    expect(() => planRestore(device([review('x', 'missing', 1)]), device([]), scheduler)).toThrow(ReplayError)
  })

  it('verifies a confirmed plan inside the write with one replay', () => {
    const backup = { events: backupEvents(3), settings: { goal: 1 } }
    const expected = expectationOf(plan([], backup.events, {}, backup.settings))
    const review = vi.spyOn(scheduler, 'review')
    try {
      expect(verifyRestore({ events: [], settings: {} }, backup, expected, scheduler)).toEqual({ events: backup.events, history: [], savedLexemes: [], settingKeys: ['goal'], settings: backup.settings })
      expect(review).toHaveBeenCalledTimes(3)
    } finally {
      review.mockRestore()
    }
  })

  it('rejects a confirmed plan when the stored data changed or no longer combines', () => {
    const backup = { events: backupEvents(1), settings: { goal: 1 } }
    const expected = expectationOf(plan([], backup.events, {}, backup.settings))
    const verify = (events: Event[], settings = {}) => verifyRestore({ events, settings }, backup, expected, scheduler)
    expect(verify([], { goal: 2 })).toBeNull()
    expect(verify([deck('other', 0)])).toBeNull()
    const sameCount = { ...expected, deviceEvents: 1 }
    expect(verifyRestore({ events: [deck('other', 0, 'de')], settings: {} }, backup, sameCount, scheduler)).toBeNull()
    const conflicting = structuredClone(backup.events[0]!)
    if (conflicting.type === 'deckChanged') conflicting.deck.name = 'Other'
    expect(verifyRestore({ events: [conflicting], settings: {} }, backup, { ...expected, eventIds: expected.eventIds.slice(1), deviceEvents: 1 }, scheduler)).toBeNull()
  })

  it('keeps a "__proto__" setting as an ordinary key', () => {
    const backup = JSON.parse('{"__proto__": 1}') as Record<string, number>
    const result = restoredSettings({}, backup, ['__proto__'])
    expect(Object.getPrototypeOf(result)).toBe(Object.prototype)
    expect(Object.prototype.hasOwnProperty.call(result, '__proto__')).toBe(true)
  })
})

describe('ReplayError', () => {
  const base = backupEvents(1)
  const cases: [Event[], string][] = [
    [[...base, base[1]!].map((event, i) => i === 4 ? { ...event, id: 'dup' } : event), 'noteExists'],
    [[{ id: 'e', schemaVersion: 1, timestamp: at(1), type: 'noteEdited', note: makeNote({ id: 'none' }) }], 'editMissingNote'],
    [[{ id: 'e', schemaVersion: 1, timestamp: at(1), type: 'noteDeleted', noteId: 'none' }], 'deleteMissingNote'],
    [[noteWithCard('x', 1)[1]!], 'invalidCardAddition'],
    [[review('e', 'none', 1)], 'reviewMissingCard'],
    [[...base.slice(0, 3), { ...review('e', 'b0', 5), timestamp: at(6) }], 'reviewTimeMismatch'],
    [[{ id: 'e', schemaVersion: 1, timestamp: at(1), type: 'reviewUndone', reviewEventId: 'none' }], 'undoUnknownReview'],
    [[deck('a', 1, 'fr'), ...noteWithCard('n', 2), deck('e', 3, 'de')], 'deckLanguageChange'],
  ]
  it.each(cases)('reports the reason and event ID (%#)', (log, reason) => {
    try {
      reduceEvents(log, scheduler)
      expect.unreachable()
    } catch (error) {
      expect(error).toBeInstanceOf(ReplayError)
      expect((error as ReplayError).reason).toBe(reason)
      expect(describeProblem({ kind: 'backup', reason: (error as ReplayError).reason, detail: (error as ReplayError).detail }).report).not.toContain('undefined')
    }
  })
})

describe('backup format problems', () => {
  const valid = writeJsonBackup(backupEvents(13), { goal: 20 })
  function text(source: string) {
    try {
      readJsonBackup(source)
    } catch (error) {
      return describeFormatProblem(error)
    }
    throw new Error('Expected a format problem')
  }

  it.each([
    [2, 'card', 'schedulingState'],
    [3, 'review', 'stateBefore'],
    [3, 'review', 'stateAfter'],
  ] as const)('locates an unknown scheduling field at %i.%s.%s', (index, record, field) => {
    const parsed = JSON.parse(valid)
    parsed.events[index][record][field] = scheduler.initialState(at(0))
    expect(text(JSON.stringify(parsed))).toBe(`Event ${index + 1} of ${parsed.events.length} has an invalid ${record} ${field}.`)
    expect(() => writeJsonBackup(parsed.events, parsed.settings)).toThrow(BackupFormatError)
  })

  it('maps each fault to the text shown', () => {
    expect(text('{')).toBe('The file is not valid JSON.')
    expect(text(valid.replace('"version":2', '"version":3'))).toBe('Backup version 3 is not supported. It may come from a newer version of the app.')
    expect(text(valid.replace('"version":2', '"version":1,"extra":true'))).toBe('The backup is missing its events or settings, or has fields this app does not know.')
    const parsed = JSON.parse(valid)
    parsed.events[12].timestamp = 'yesterday'
    expect(text(JSON.stringify(parsed))).toBe(`Event 13 of ${parsed.events.length} has an invalid timestamp.`)
    parsed.events[12].timestamp = at(1)
    parsed.events[13].note.tags = [1]
    expect(text(JSON.stringify(parsed))).toBe(`Event 14 of ${parsed.events.length} has an invalid note tags.`)
    expect(text(valid.replace('"settings":{', '"settings":{"goal":1,'))).toBe('The backup repeats a field name.')
  })

  it('throws BackupFormatError with the path', () => {
    expect(() => readJsonBackup(valid.replace('"version":2', '"version":"1"'))).toThrow(BackupFormatError)
  })

  it('describes an invalid setting by key', () => {
    expect(describeFormatProblem(new BackupFormatError('$.settings.goal.nested'))).toBe('The setting goal has an invalid value.')
  })
})

describe('problem reports', () => {
  it('never contain note text or setting values, and copy full IDs', () => {
    const backup = backupEvents(1)
    const changed = structuredClone(backup)
    if (changed[1]!.type === 'noteAdded') changed[1]!.note.targetText = 'secret words'
    const conflict = describeProblem(problem(changed.slice(0, 2), backup))
    expect(conflict.report).toMatch(/^Event ID b0-a… is event 2 of 4 in the backup \(note added, .+\) and event 2 of 2 on this device \(note added, .+\)\. Their contents differ\.$/)
    expect(conflict.details).toContain('Event ID b0-a is')
    for (const text of [conflict.report, conflict.details]) {
      expect(text).not.toContain('secret')
      expect(text).not.toContain('front b0')
    }
  })
})

it('detects an interleaved base language conflict before either first note', () => {
  const other = deck('other', 1)
  if (other.type !== 'deckChanged') throw new Error('Expected deck fixture')
  other.deck.baseLanguageCode = 'de'
  const result = planRestore(
    { events: [deck('local', 0), ...noteWithCard('a', 2)], settings: {} },
    { events: [other, ...noteWithCard('b', 3)], settings: {} }, scheduler,
  )
  expect(result).toMatchObject({ ok: false, problem: { kind: 'combined', reason: 'deckLanguageChange', detail: { from: 'en', to: 'de' } } })
})
