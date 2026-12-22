import { makeCard, makeDeckEvent, makeNote, makeReview } from './fixtures'
import { expect, it } from 'vitest'
import type { Event } from '../src/core/events'
import { reduceEvents } from '../src/core/events'
import { readJsonBackup, writeJsonBackup } from '../src/infra/importExport/json'
import { createFsrsScheduler } from '../src/infra/scheduler/fsrs'
import { BackupCheckError, prepareBackup } from '../src/modules/backup'

const scheduler = createFsrsScheduler()
const timestamp = new Date(2026, 0, 2, 0, 1).toISOString()
const clock = { now: () => timestamp }
const codec = { read: readJsonBackup, write: writeJsonBackup }
const base = { timestamp, schemaVersion: 1 as const }
const note = makeNote({ targetText: 'été', meaning: 'summer' })
const events: Event[] = [
  makeDeckEvent(),
  { ...base, id: '1', type: 'noteAdded', note },
  { ...base, id: '2', type: 'noteDeleted', noteId: note.id },
]
const settings = { language: 'fr', nested: [true, null] }
const storage = { readSettingsHistory: async () => ({ version: 1 as const, records: [] }), readEvents: async () => events, readSettings: async () => settings }
const services = { clock, scheduler, storage }

it('checks exact UTF-8 bytes and preserves deleted content, order, local date and settings', async () => {
  const result = await prepareBackup(services, codec)
  expect(result).toMatchObject({ notes: 0, events: 3, file: { name: 'eidetic-pedantry-backup-2026-01-02.json', mime: 'application/json' } })
  expect(result!.file.bytes[0]).toBe(123)
  const copy = readJsonBackup(new TextDecoder().decode(result!.file.bytes))
  expect(copy).toEqual({ version: 2, savedLexemes: [], events, settings, settingsHistory: { version: 1, records: [] } })
  expect(reduceEvents(copy.events, scheduler)).toEqual(reduceEvents(events, scheduler))
})

it('rejects corruption, reordered events and changed settings before delivery', async () => {
  for (const write of [
    () => '{',
    () => writeJsonBackup([...events].reverse(), settings),
    () => writeJsonBackup(events, { ...settings, language: 'es' }),
    () => writeJsonBackup(events, {}),
  ]) {
    await expect(prepareBackup(services, { ...codec, write })).rejects.toThrow(BackupCheckError)
  }
})

it('uses the captured log and later settings read without a second event read', async () => {
  const log = events.slice(0, 2)
  const result = await prepareBackup({ clock, scheduler, storage: {
    ...storage, readEvents: async () => log.slice(),
    readSettings: async () => { log.push(events[2]!); return settings },
  } }, codec)
  expect(result?.notes).toBe(1)
  expect(readJsonBackup(new TextDecoder().decode(result!.file.bytes)).settings).toEqual(settings)
})

it('verifies 20,000 events', async () => {
  const log: Event[] = Array.from({ length: 19999 }, (_, i) => ({
    ...base, id: String(i).padStart(5, '0'), type: 'noteAdded', note: { ...note, id: String(i) },
  }))
  log.unshift(makeDeckEvent())
  const result = await prepareBackup({ ...services, storage: { ...storage, readEvents: async () => log } }, codec)
  expect(result?.events).toBe(20000)
}, 30000)

it('preserves independent schedules, review history and undo on replay', async () => {
  const stateBefore = scheduler.initialState(timestamp)
  const stateAfter = scheduler.review(stateBefore, 'good', timestamp)
  const log: Event[] = [
    makeDeckEvent(), events[1]!,
    makeDeckEvent({ name: 'French' }, '2', timestamp),
    { ...base, id: '3', type: 'cardAdded', card: makeCard({ id: 'a', noteId: note.id }) },
    { ...base, id: '4', type: 'cardAdded', card: makeCard({ id: 'b', noteId: note.id, type: 'production' }) },
    { ...base, id: '5', type: 'cardReviewed', review: makeReview({ id: 'r1', cardId: 'a', timestamp }) },
    { ...base, id: '6', type: 'cardReviewed', review: makeReview({ id: 'r2', cardId: 'b', timestamp }) },
    { ...base, id: '7', type: 'reviewUndone', reviewEventId: '6' },
  ]
  const result = await prepareBackup({ ...services, storage: { ...storage, readEvents: async () => log } }, codec)
  const copy = readJsonBackup(new TextDecoder().decode(result!.file.bytes))
  expect(copy.events).toEqual(log)
  const replay = reduceEvents(copy.events, scheduler)
  expect(replay).toEqual(reduceEvents(log, scheduler))
  expect(replay.cards.map(c => c.schedulingState)).toEqual([stateAfter, stateBefore])
})
