import { expect, it } from 'vitest'
import { reduceEvents, type Event } from '../src/core/events'
import { expectationOf, planRestore, type RestoreSource } from '../src/core/restore'
import { readJsonBackup, writeJsonBackup } from '../src/infra/importExport/json'
import { createMemoryStorage } from '../src/infra/storage/memory'
import { prepareBackup } from '../src/modules/backup'
import { describeProblem } from '../src/modules/restore'
import { makeDeckEvent, makeNoteEvents, makeReview } from './fixtures'
import { at, scheduler } from './restore-fixtures'

const travel = makeDeckEvent({ id: 'travel', name: 'Travel', baseLanguageCode: 'de' }, 'create', at(1))
const empty = makeDeckEvent({ id: 'empty', name: 'Empty' }, 'empty-event', at(2))
const removed: Event = { type: 'deckDeleted', deckId: 'travel', id: 'remove', timestamp: at(4), schemaVersion: 2, parentIds: ['create'], reportedAt: at(4) }
const replacement = makeDeckEvent({ ...travel.deck, id: 'replacement' }, 'replace', at(5))
const source = (events: readonly Event[]): RestoreSource => ({ events, settings: {} })

async function restore(storage: ReturnType<typeof createMemoryStorage>, backup: RestoreSource) {
  const check = planRestore(source(await storage.readEvents()), backup, scheduler)
  if (!check.ok) throw new Error(describeProblem(check.problem).report)
  await storage.restoreBackup(backup, expectationOf(check.plan))
  return check.plan
}

it('delivers empty and renamed decks with their ownership, languages, schedules and reviews', async () => {
  const storage = createMemoryStorage(scheduler)
  const events: Event[] = [
    travel, empty, ...makeNoteEvents({ note: { deckId: 'travel' }, timestamp: at(3) }),
    { type: 'cardReviewed', id: 'review', timestamp: at(4), schemaVersion: 1, review: makeReview({ timestamp: at(4) }) },
    { ...travel, deck: { ...travel.deck, name: 'Holiday', description: 'Guide' }, id: 'rename', timestamp: at(5), schemaVersion: 2, parentIds: ['create'], reportedAt: at(5) },
  ]
  await storage.appendEvents(events)
  const prepared = await prepareBackup({ storage, scheduler, clock: { now: () => at(6) } }, { read: readJsonBackup, write: writeJsonBackup })
  const backup = readJsonBackup(new TextDecoder().decode(prepared!.file.bytes))
  const target = createMemoryStorage(scheduler)
  expect(await restore(target, backup)).toMatchObject({ decksBefore: 0, decksAfter: 2 })
  expect(await target.readEvents()).toEqual(events)
  expect(reduceEvents(await target.readEvents(), scheduler)).toEqual(reduceEvents(events, scheduler))
})

it('keeps retired IDs after name reuse, repeated restore and an older backup', async () => {
  const target = createMemoryStorage(scheduler)
  const events = [travel, removed, replacement]
  const backup = readJsonBackup(writeJsonBackup(events, {}))
  expect(await restore(target, backup)).toMatchObject({ decksAfter: 1, deckDeletions: 1 })
  expect(await restore(target, backup)).toMatchObject({ events: [], deckDeletions: 0 })
  expect(await restore(target, source([travel]))).toMatchObject({ events: [] })
  expect((await target.readLibrary()).decks).toEqual([replacement.deck])
  expect(await target.readEvents()).toEqual(events)
})

it('restores a legacy Default with a non-English base language', async () => {
  const original = makeDeckEvent({ baseLanguageCode: 'de' })
  const target = createMemoryStorage(scheduler)
  await restore(target, readJsonBackup(JSON.stringify({ ...source([original]), version: 1 })))
  expect((await target.readLibrary()).decks).toEqual([original.deck])
})

it.each([3, 5])('protects a note added at minute %i against a concurrent deck deletion', async minute => {
  const target = createMemoryStorage(scheduler)
  const local = [travel, ...makeNoteEvents({ note: { deckId: 'travel' }, timestamp: at(minute) })]
  await target.appendEvents(local)
  const backup = { ...source([travel, removed]), settings: { goal: 4 } }
  const check = planRestore(source(local), backup, scheduler)
  if (check.ok) throw new Error('Expected a conflict')
  expect(describeProblem(check.problem).report).toContain(minute === 3 ? 'still contains notes' : 'deleted deck')
  await expect(target.restoreBackup(backup, { deviceEvents: local.length, eventIds: ['remove'], historyIds: [], settingKeys: ['goal'] })).rejects.toThrow()
  expect(await target.readEvents()).toEqual(local)
  expect(await target.readSettings()).toEqual({})
})

it('explains protected deletions and distinct live decks with the same name', () => {
  const duplicate = makeDeckEvent({ id: 'another', name: ' TRAVEL ' }, 'other', at(2))
  const invalid = source([makeDeckEvent(), { id: 'delete', timestamp: at(2), schemaVersion: 1, deckId: 'default', type: 'deckDeleted' }])
  const deletion = planRestore(source([]), invalid, scheduler)
  expect(deletion).toMatchObject({ ok: false, problem: { kind: 'backup', reason: 'deleteDefaultDeck' } })
  const conflict = planRestore(source([travel]), source([duplicate]), scheduler)
  if (conflict.ok) throw new Error('Expected duplicate deck names')
  expect(describeProblem(conflict.problem).report).toContain('two live decks the same name')
})

it.each([
  ['travel', '   ', 'blank deck name'],
  ['travel', ' DEFAULT ', 'reserved for Default'],
  ['default', 'Travel', 'renames Default'],
])('rejects an invalid restored name for %s (%s) before writing', async (id, name, reason) => {
  const target = createMemoryStorage(scheduler)
  const original = id === 'default' ? [makeDeckEvent()] : []
  if (original.length) await target.appendEvents(original)
  const change = makeDeckEvent({ id, name }, 'change', at(3))
  const backup = readJsonBackup(writeJsonBackup([...original, change], {}))
  const check = planRestore(source(original), backup, scheduler)
  if (check.ok) throw new Error('Accepted an invalid deck name')
  expect(describeProblem(check.problem).report).toContain(reason)
  await expect(target.restoreBackup(backup, {
    deviceEvents: original.length, eventIds: ['change'], historyIds: [], settingKeys: [],
  })).rejects.toThrow()
  expect(await target.readEvents()).toEqual(original)
})
