import { initialDeck } from './deck-fixture'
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
const note = { id: 'n', schemaVersion: 2, targetText: 'été', meaning: 'summer', deckId: 'default', tags: [] }
const events: Event[] = [
  initialDeck,
  { ...base, id: '1', type: 'noteAdded', note },
  { ...base, id: '2', type: 'noteDeleted', noteId: note.id },
]
const settings = { language: 'fr', nested: [true, null] }
const storage = { readEvents: async () => events, readSettings: async () => settings }
const services = { clock, scheduler, storage }

it('checks exact UTF-8 bytes and preserves deleted content, order, local date and settings', async () => {
  const result = await prepareBackup(services, codec)
  expect(result).toMatchObject({ notes: 0, events: 3, file: { name: 'eidetic-pedantry-backup-2026-01-02.json', mime: 'application/json' } })
  expect(result!.file.bytes[0]).toBe(123)
  const copy = readJsonBackup(new TextDecoder().decode(result!.file.bytes))
  expect(copy).toEqual({ version: 1, events, settings })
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
    readEvents: async () => log.slice(),
    readSettings: async () => { log.push(events[2]!); return settings },
  } }, codec)
  expect(result?.notes).toBe(1)
  expect(readJsonBackup(new TextDecoder().decode(result!.file.bytes)).settings).toEqual(settings)
})

it('verifies 20,000 events', async () => {
  const log: Event[] = Array.from({ length: 19999 }, (_, i) => ({
    ...base, id: String(i).padStart(5, '0'), type: 'noteAdded', note: { ...note, id: String(i) },
  }))
  log.unshift(initialDeck)
  const result = await prepareBackup({ ...services, storage: { ...storage, readEvents: async () => log } }, codec)
  expect(result?.events).toBe(20000)
}, 30000)

it('preserves independent schedules, review history and undo on replay', async () => {
  const stateBefore = scheduler.initialState(timestamp)
  const stateAfter = scheduler.review(stateBefore, 'good', timestamp)
  const review = { timestamp, schemaVersion: 1, grade: 'good' as const }
  const card = { schemaVersion: 2, noteId: 'n' }
  const log: Event[] = [
    initialDeck, events[1]!,
    { ...base, id: '2', type: 'deckChanged', deck: { id: 'default', schemaVersion: 2, baseLanguageCode: 'en', targetLanguageCode: 'fr', name: 'French' } },
    { ...base, id: '3', type: 'cardAdded', card: { ...card, id: 'a', type: 'recognition' } },
    { ...base, id: '4', type: 'cardAdded', card: { ...card, id: 'b', type: 'production' } },
    { ...base, id: '5', type: 'cardReviewed', review: { ...review, id: 'r1', cardId: 'a' } },
    { ...base, id: '6', type: 'cardReviewed', review: { ...review, id: 'r2', cardId: 'b' } },
    { ...base, id: '7', type: 'reviewUndone', reviewEventId: '6' },
  ]
  const result = await prepareBackup({ ...services, storage: { ...storage, readEvents: async () => log } }, codec)
  const copy = readJsonBackup(new TextDecoder().decode(result!.file.bytes))
  expect(copy.events).toEqual(log)
  const replay = reduceEvents(copy.events, scheduler)
  expect(replay).toEqual(reduceEvents(log, scheduler))
  expect(replay.cards.map(c => c.schedulingState)).toEqual([stateAfter, stateBefore])
})
