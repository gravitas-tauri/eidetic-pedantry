import { reduceEvents } from '../../core/events'
import type { Event } from '../../core/events'
import type { Scheduler } from '../../core/scheduler'
import { prepareNoteDeletion, prepareNoteEdit } from '../../core/storage'
import type { Settings, Storage } from '../../core/storage'

/** Create isolated, non-persistent storage, primarily for tests. */
export function createMemoryStorage(scheduler: Scheduler): Storage {
  const events: Event[] = []
  let settings: Settings = {}

  async function appendEvents(batch: readonly Event[]): Promise<void> {
    const copy = structuredClone(batch)
    reduceEvents([...events, ...copy], scheduler)
    for (const event of copy) events.push(event)
  }

  return {
    async appendEvent(event) {
      return appendEvents([event])
    },
    appendEvents,
    async appendNoteEdit(expected, edited, eventId, now) {
      const [expectedCopy, editedCopy] = structuredClone([expected, edited])
      events.push(prepareNoteEdit(events, expectedCopy!, editedCopy!, eventId, now, scheduler))
    },
    async appendNoteDeletion(expected, eventId, now) {
      events.push(prepareNoteDeletion(events, structuredClone(expected), eventId, now, scheduler))
    },
    async readEvents() {
      return structuredClone(events)
    },
    async readNotes() {
      return reduceEvents(events, scheduler).notes
    },
    async readCards() {
      return reduceEvents(events, scheduler).cards
    },
    async readSettings() {
      return structuredClone(settings)
    },
    async writeSettings(value) {
      settings = structuredClone(value)
    },
  }
}