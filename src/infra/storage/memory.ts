import { reduceEvents } from '../../core/events'
import type { Event } from '../../core/events'
import { restoredSettings, StaleRestoreError, verifyRestore } from '../../core/restore'
import type { Scheduler } from '../../core/scheduler'
import type { LanguagePair } from '../../core/model'
import { prepareAppend, prepareDeckChange, prepareNoteDeletion, prepareNoteEdit, prepareSettingsRecovery } from '../../core/storage'
import type { PurgeableStorage, Settings, SettingsRecoveryEntry } from '../../core/storage'

/** Create isolated, non-persistent storage, primarily for tests. */
export function createMemoryStorage(scheduler: Scheduler): PurgeableStorage {
  const events: Event[] = []
  let settings: Settings = {}
  const recoveryLog: SettingsRecoveryEntry[] = []

  async function appendEvents(batch: readonly Event[], pair?: LanguagePair): Promise<void> {
    const copy = structuredClone(batch)
    for (const event of prepareAppend(events, copy, scheduler, pair)) events.push(event)
  }

  return {
    async purge() {
      events.length = 0
      settings = {}
      recoveryLog.length = 0
    },
    async appendEvent(event) {
      return appendEvents([event])
    },
    appendEvents,
    async appendDeckChange(command, eventId, now) {
      events.push(prepareDeckChange(events, structuredClone(command), eventId, now, scheduler))
    },
    async appendNoteEdit(expected, edited, eventId, now) {
      const [expectedCopy, editedCopy] = structuredClone([expected, edited])
      events.push(prepareNoteEdit(events, expectedCopy!, editedCopy!, eventId, now, scheduler))
    },
    async appendNoteDeletion(expected, eventId, now) {
      events.push(prepareNoteDeletion(events, structuredClone(expected), eventId, now, scheduler))
    },
    async restoreBackup(backup, expected) {
      const copy = structuredClone(backup)
      const additions = verifyRestore({ events, settings }, copy, expected, scheduler)
      if (!additions) throw new StaleRestoreError()
      // Build everything that can fail first, then apply with steps that cannot throw.
      // A loop, not push(...events), so large backups stay under the argument limit.
      const nextSettings = additions.settingKeys.length ? restoredSettings(settings, copy.settings, additions.settingKeys) : settings
      for (const event of additions.events) events.push(event)
      settings = nextSettings
    },
    async readEvents() {
      return structuredClone(events)
    },
    async readLibrary() {
      const { notes, decks, cards, links } = reduceEvents(events, scheduler)
      return { notes, decks, cards, links }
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
    async recoverStudySessionSettings(expected, replacement, id, timestamp) {
      const [expectedCopy, replacementCopy] = structuredClone([expected, replacement])
      const entry = prepareSettingsRecovery(settings, recoveryLog, expectedCopy!, replacementCopy!, id, timestamp)
      if (!entry) return false
      const nextSettings = { ...settings, studySession: replacementCopy! }
      recoveryLog.push(entry)
      settings = nextSettings
      return true
    },
    async readSettingsRecoveryLog() {
      return structuredClone(recoveryLog)
    },
  }
}