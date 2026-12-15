import { reduceEvents } from '../../core/events'
import type { Event } from '../../core/events'
import type { Scheduler } from '../../core/scheduler'
import type { Settings, Storage } from '../../core/storage'

/** Create isolated, non-persistent storage, primarily for tests. */
export function createMemoryStorage(scheduler: Scheduler): Storage {
  const events: Event[] = []
  let settings: Settings = {}

  return {
    async appendEvent(event) {
      const copy = structuredClone(event)
      reduceEvents([...events, copy], scheduler)
      events.push(copy)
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