import { historyRecords, recordSettings } from '../../core/storage/history'
import { systemClock, cryptoIdGenerator } from '../platform/sources'
import { savedLexemeStore, createLexiconStore, upgradeLexiconStores, lexiconStores, writeImportLexicon } from './lexiconStore'
import { createSyncRecords, upgradeSyncStore } from './syncRecords'
import type { SavedLexeme, LexiconStore } from '../../core/ports/LexiconStore'
import type { SyncRecords } from '../../core/ports/SyncRecords'
import { reduceEvents } from '../../core/events'
import type { Event } from '../../core/events'
import { StaleRestoreError, verifyRestore } from '../../core/restore'
import type { RestoreExpectation, RestoreSource } from '../../core/restore'
import type { Scheduler } from '../../core/scheduler'
import type { CapturePair } from '../../core/storage'
import { updatedSettings, prepareAppend, prepareDeckChange, prepareNoteDeletion, prepareNoteEdit, prepareNoteCardEdit, prepareSettingsRecovery } from '../../core/storage'
import type { ImportLexiconData, Settings, SettingsHistory, SettingsRecoveryEntry, Storage } from '../../core/storage'

// The version gate excludes cached writers which write settings without history.
// No stored events are rewritten during the upgrade.
const DATABASE_VERSION = 6
const SETTINGS_HISTORY = 'history'
const EVENTS = 'events'
const SETTINGS = 'settings'
const RECOVERY_LOG = 'recoveryLog'

export interface IndexedDbStorage extends Storage {
  initializeSettings(): Promise<boolean>
  onLibraryChange(listener: () => void): void
  /** Call back after each local write to events, settings or saved lexemes commits. Leaves out what a sync commit adds. */
  onLocalChange(listener: () => void): void
  lexiconStore: LexiconStore
  syncRecords: SyncRecords
  /** Close this connection when it is no longer needed. */
  close(): void
}

/** Delete the entire database without opening or reading it. A blocked request remains pending. */
export function purgeIndexedDbStorage(onBlocked: () => void, name = 'eidetic-pedantry'): Promise<void> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.deleteDatabase(name)
    request.onblocked = () => onBlocked()
    request.onerror = () => reject(request.error ?? new Error('IndexedDB deletion failed'))
    request.onsuccess = () => resolve()
  })
}

/**
 * Open local storage. Schema upgrades are applied in the IndexedDB upgrade
 * transaction; a database from a newer app version is never downgraded.
 * Projections and append validation use the supplied scheduler, as in memory storage.
 */
export async function createIndexedDbStorage(scheduler: Scheduler, name = 'eidetic-pedantry', onInvalidated?: () => void): Promise<IndexedDbStorage> {
  const db = await new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(name, DATABASE_VERSION)
    let blocked = false
    request.onupgradeneeded = event => {
      if (blocked) {
        request.transaction?.abort()
        return
      }
      if (event.oldVersion < 1) {
        request.result.createObjectStore(EVENTS, { autoIncrement: true })
        request.result.createObjectStore(SETTINGS)
      }
      if (event.oldVersion < 2) upgradeLexiconStores(request.result)
      if (event.oldVersion < 5) upgradeSyncStore(request.result)
    }
    request.onblocked = () => {
      blocked = true
      reject(new DOMException('IndexedDB upgrade blocked by another connection', 'UpgradeBlockedError'))
    }
    request.onerror = () => reject(request.error)
    request.onsuccess = () => {
      const database = request.result
      if (blocked) {
        database.close()
        return
      }
      database.onversionchange = () => {
        database.close()
        onInvalidated?.()
      }
      resolve(database)
    }
  })

  let libraryChanged: (() => void) | undefined
  let localChanged: (() => void) | undefined

  function readEvents(): Promise<Event[]> {
    return new Promise((resolve, reject) => {
      const transaction = db.transaction(EVENTS, 'readonly')
      const request = transaction.objectStore(EVENTS).getAll()
      transaction.oncomplete = () => resolve(request.result as Event[])
      transaction.onabort = () => reject(transaction.error ?? new Error('IndexedDB read aborted'))
    })
  }

  async function appendEvents(events: readonly Event[], pair?: CapturePair, lexicon?: ImportLexiconData): Promise<void> {
    const copy = structuredClone(events)
    const data = lexicon && structuredClone(lexicon)
    const expected = pair && { ...pair }
    return new Promise((resolve, reject) => {
      const transaction = db.transaction(data ? [EVENTS, ...lexiconStores] : EVENTS, 'readwrite')
      const store = transaction.objectStore(EVENTS)
      const request = store.getAll()
      let validationError: unknown
      request.onsuccess = () => {
        try {
          for (const event of prepareAppend(request.result as Event[], copy, scheduler, expected)) store.add(event)
          if (data) writeImportLexicon(transaction, data)
        } catch (error) {
          validationError = error
          transaction.abort()
        }
      }
      transaction.oncomplete = () => {
        resolve()
        if (copy.some(event => event.type === 'noteAdded' || event.type === 'noteEdited' || event.type === 'deckChanged')) libraryChanged?.()
        localChanged?.()
      }
      transaction.onabort = () => reject(validationError ?? transaction.error ?? new Error('IndexedDB append aborted'))
    })
  }

  // One transaction over both stores: IndexedDB commits all of it or none of it (E12).
  function restoreBackup(backup: RestoreSource, expected: RestoreExpectation): Promise<void> {
    const copy = structuredClone(backup)
    return new Promise((resolve, reject) => {
      const transaction = db.transaction([EVENTS, SETTINGS, savedLexemeStore], 'readwrite')
      const words = transaction.objectStore(savedLexemeStore)
      const saved = words.getAll()
      const events = transaction.objectStore(EVENTS)
      const settings = transaction.objectStore(SETTINGS)
      const readEventsRequest = events.getAll()
      const readSettingsRequest = settings.get('current')
      const history = settings.get(SETTINGS_HISTORY)
      let failure: unknown
      // IndexedDB completes the earlier reads first.
      history.onsuccess = () => {
        try {
          const stored = {
            savedLexemes: saved.result as SavedLexeme[],
            settingsHistory: history.result as SettingsHistory | undefined,
            events: readEventsRequest.result as Event[],
            settings: (readSettingsRequest.result as Settings | undefined) ?? {},
          }
          const additions = verifyRestore(stored, copy, expected, scheduler, sources)
          if (!additions) {
            // noinspection ExceptionCaughtLocallyJS
            throw new StaleRestoreError()
          }
          for (const item of additions.savedLexemes) words.put(item, item.lexeme.id)
          for (const event of additions.events) events.add(event)
          if (additions.history.length) {
            settings.put({ version: 1, records: [...(stored.settingsHistory?.records ?? []), ...additions.history] }, SETTINGS_HISTORY)
          }
          settings.put(additions.settings, 'current')
        } catch (error) {
          failure = error
          transaction.abort()
        }
      }
      transaction.oncomplete = () => {
        resolve()
        localChanged?.()
      }
      transaction.onabort = () => reject(failure ?? transaction.error ?? new Error('IndexedDB restore aborted'))
    })
  }

  function appendChange(prepare: (events: Event[]) => Event): Promise<void> {
    return new Promise((resolve, reject) => {
      const transaction = db.transaction(EVENTS, 'readwrite')
      const store = transaction.objectStore(EVENTS)
      const request = store.getAll()
      let validationError: unknown
      request.onsuccess = () => {
        try {
          store.add(prepare(request.result as Event[]))
        } catch (error) {
          validationError = error
          transaction.abort()
        }
      }
      transaction.oncomplete = () => {
        resolve()
        localChanged?.()
      }
      transaction.onabort = () => reject(validationError ?? transaction.error ?? new Error('IndexedDB append aborted'))
    })
  }

  function changeSettings(change: (current: Settings) => Settings | undefined): Promise<boolean> {
    return new Promise((resolve, reject) => {
      const transaction = db.transaction(SETTINGS, 'readwrite')
      const store = transaction.objectStore(SETTINGS)
      const request = store.get('current')
      const history = store.get(SETTINGS_HISTORY)
      let failure: unknown
      let written = false
      history.onsuccess = () => {
        try {
          const current = request.result ?? {}
          const next = change(current)
          if (!next) return
          const records = historyRecords(history.result)
          const updated = recordSettings(records, current, next, sources)
          if (updated.records.length !== records.length) store.put(updated, SETTINGS_HISTORY)
          if (next !== current) store.put(next, 'current')
          written = true
        } catch (error) {
          failure = error
          transaction.abort()
        }
      }
      transaction.oncomplete = () => {
        resolve(written)
        if (written) localChanged?.()
      }
      transaction.onabort = () => reject(failure ?? transaction.error ?? new Error('Settings update aborted'))
    })
  }

  return {
    onLibraryChange(listener) { libraryChanged = listener },
    onLocalChange(listener) { localChanged = listener },
    lexiconStore: createLexiconStore(db, EVENTS, SETTINGS, scheduler, () => libraryChanged?.(), () => localChanged?.()),
    syncRecords: createSyncRecords(db, cryptoIdGenerator, { events: EVENTS, settings: SETTINGS, settingsHistory: SETTINGS_HISTORY }, () => libraryChanged?.()),
    async appendEvent(event) {
      return appendEvents([event])
    },
    appendEvents,
    appendStudyChanges(prepare, filtersOnly) {
      return new Promise<void>((resolve, reject) => {
        const tx = db.transaction(filtersOnly ? [EVENTS, SETTINGS] : [EVENTS, savedLexemeStore, SETTINGS], 'readwrite')
        const store = tx.objectStore(EVENTS)
        const history = store.getAll()
        const copies = filtersOnly ? undefined : tx.objectStore(savedLexemeStore).getAll()
        const settings = tx.objectStore(SETTINGS).get('current')
        let failure: unknown
        let written = false
        settings.onsuccess = () => {
          try {
            const changes = prepare(history.result, copies?.result ?? [], settings.result ?? {})
            if (changes.length) {
              for (const event of prepareAppend(history.result, changes, scheduler)) store.add(event)
              written = true
            }
          } catch (cause) {
            failure = cause
            tx.abort()
          }
        }
        tx.oncomplete = () => {
          resolve()
          if (written) localChanged?.()
        }
        tx.onabort = () => reject(failure ?? tx.error ?? new Error('Study changes aborted'))
      })
    },
    async appendDeckChange(command, eventId, now) {
      const copy = structuredClone(command)
      await appendChange(events => prepareDeckChange(events, copy, eventId, now, scheduler))
      libraryChanged?.()
    },
    async appendNoteEdit(expected, edited, eventId, now) {
      const [expectedCopy, editedCopy] = structuredClone([expected, edited])
      await appendChange(events => prepareNoteEdit(events, expectedCopy!, editedCopy!, eventId, now, scheduler))
      libraryChanged?.()
    },
    async appendNoteCardEdit(expected, edited, eventId, now, choices) {
      const copy = structuredClone({ expected, edited, choices })
      await new Promise<void>((resolve, reject) => {
        const transaction = db.transaction([EVENTS, SETTINGS], 'readwrite')
        const eventStore = transaction.objectStore(EVENTS)
        const settingsStore = transaction.objectStore(SETTINGS)
        const events = eventStore.getAll()
        const current = settingsStore.get('current')
        const history = settingsStore.get(SETTINGS_HISTORY)
        let failure: unknown
        history.onsuccess = () => {
          try {
            const settings = (current.result as Settings | undefined) ?? {}
            const result = prepareNoteCardEdit(events.result as Event[], settings, copy.expected, copy.edited, eventId, now, copy.choices, scheduler)
            const updated = recordSettings(historyRecords(history.result), settings, result.settings, sources)
            for (const event of result.events) eventStore.add(event)
            settingsStore.put(result.settings, 'current')
            settingsStore.put(updated, SETTINGS_HISTORY)
          } catch (error) {
            failure = error
            transaction.abort()
          }
        }
        transaction.oncomplete = () => {
          resolve()
          localChanged?.()
        }
        transaction.onabort = () => reject(failure ?? transaction.error ?? new Error('IndexedDB edit aborted'))
      })
      libraryChanged?.()
    },
    async appendNoteDeletion(expected, eventId, now) {
      const copy = structuredClone(expected)
      return appendChange(events => prepareNoteDeletion(events, copy, eventId, now, scheduler))
    },
    async restoreBackup(backup, expected) {
      await restoreBackup(backup, expected)
      libraryChanged?.()
    },
    readEvents,
    async readLibrary() {
      const { notes, decks, cards, links, reviews } = reduceEvents(await readEvents(), scheduler)
      return { notes, decks, cards, links, reviews }
    },
    async readNotes() {
      return reduceEvents(await readEvents(), scheduler).notes
    },
    async readCards() {
      return reduceEvents(await readEvents(), scheduler).cards
    },
    readSettingsSnapshot() {
      return new Promise((resolve, reject) => {
        const transaction = db.transaction(SETTINGS, 'readonly')
        const store = transaction.objectStore(SETTINGS)
        const current = store.get('current')
        const history = store.get(SETTINGS_HISTORY)
        transaction.oncomplete = () => resolve({
          settings: current.result ?? {},
          settingsHistory: history.result ?? { version: 1, records: [] },
        })
        transaction.onabort = () => reject(transaction.error ?? new Error('IndexedDB read aborted'))
      })
    },
    readSettingsHistory() {
      return new Promise((resolve, reject) => {
        const transaction = db.transaction(SETTINGS, 'readonly')
        const request = transaction.objectStore(SETTINGS).get(SETTINGS_HISTORY)
        transaction.oncomplete = () => resolve(request.result ?? { version: 1, records: [] })
        transaction.onabort = () => reject(transaction.error ?? new Error('IndexedDB read aborted'))
      })
    },
    readSettings() {
      return new Promise((resolve, reject) => {
        const transaction = db.transaction(SETTINGS, 'readonly')
        const request = transaction.objectStore(SETTINGS).get('current')
        transaction.oncomplete = () => resolve((request.result as Settings | undefined) ?? {})
        transaction.onabort = () => reject(transaction.error ?? new Error('IndexedDB read aborted'))
      })
    },
    initializeSettings: () => changeSettings(current => current),
    async writeSettings(settings) {
      const copy = structuredClone(settings)
      await changeSettings(() => copy)
    },
    async updateSetting(update) {
      const copy = structuredClone(update)
      return changeSettings(current => updatedSettings(current, copy))
    },
    async recoverStudySessionSettings(expected, replacement, id, timestamp) {
      const [expectedCopy, replacementCopy] = structuredClone([expected, replacement])
      return new Promise((resolve, reject) => {
        const transaction = db.transaction(SETTINGS, 'readwrite')
        const store = transaction.objectStore(SETTINGS)
        const history = store.get(SETTINGS_HISTORY)
        const settingsRequest = store.get('current')
        const logRequest = store.get(RECOVERY_LOG)
        const logKeyRequest = store.getKey(RECOVERY_LOG)
        let failure: unknown
        let recovered = false
        logKeyRequest.onsuccess = () => {
          try {
            const settings = (settingsRequest.result as Settings | undefined) ?? {}
            const log: unknown = logKeyRequest.result === undefined ? [] : logRequest.result
            if (!Array.isArray(log)) {
              // noinspection ExceptionCaughtLocallyJS
              throw new Error('Invalid settings recovery log')
            }
            const entry = prepareSettingsRecovery(settings, log as SettingsRecoveryEntry[], expectedCopy!, replacementCopy!, id, timestamp)
            if (!entry) return
            store.put(recordSettings(historyRecords(history.result), settings, { ...settings, studySession: replacementCopy! }, sources), SETTINGS_HISTORY)
            store.put([...log, entry], RECOVERY_LOG)
            store.put({ ...settings, studySession: replacementCopy! }, 'current')
            recovered = true
          } catch (error) {
            failure = error
            transaction.abort()
          }
        }
        transaction.oncomplete = () => {
          resolve(recovered)
          if (recovered) localChanged?.()
        }
        transaction.onabort = () => reject(failure ?? transaction.error ?? new Error('IndexedDB recovery aborted'))
      })
    },
    readSettingsRecoveryLog() {
      return new Promise((resolve, reject) => {
        const transaction = db.transaction(SETTINGS, 'readonly')
        const store = transaction.objectStore(SETTINGS)
        const request = store.get(RECOVERY_LOG)
        const keyRequest = store.getKey(RECOVERY_LOG)
        transaction.oncomplete = () => {
          const log: unknown = keyRequest.result === undefined ? [] : request.result
          if (!Array.isArray(log)) reject(new Error('Invalid settings recovery log'))
          else resolve(log as SettingsRecoveryEntry[])
        }
        transaction.onabort = () => reject(transaction.error ?? new Error('IndexedDB read aborted'))
      })
    },
    close() {
      db.close()
    },
  }
}
const sources = { now: systemClock.now, generate: cryptoIdGenerator.generate }
