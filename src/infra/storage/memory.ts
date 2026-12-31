import { prepareLinks, type LinkCommand } from '../../core/storage/links'
import type { LexiconStore, RefreshCounts } from '../../core/ports/LexiconStore'
import { languagePack } from '../../core/grammar'
import { recordSettings } from '../../core/storage/history'
import { systemClock, cryptoIdGenerator } from '../platform/sources'
import { reduceEvents } from '../../core/events'
import type { Event } from '../../core/events'
import { StaleRestoreError, verifyRestore } from '../../core/restore'
import type { Scheduler } from '../../core/scheduler'
import type { CapturePair } from '../../core/storage'
import { updatedSettings, prepareAppend, prepareDeckChange, prepareNoteDeletion, prepareNoteEdit, prepareNoteCardEdit, prepareSettingsRecovery } from '../../core/storage'
import type { ImportLexiconData, PurgeableStorage, Settings, SettingsHistory, SettingsRecoveryEntry } from '../../core/storage'

/** Create isolated, non-persistent storage, primarily for tests. */
export function createMemoryStorage(scheduler: Scheduler): PurgeableStorage & { lexiconStore: LexiconStore, readImportLexicon(): ImportLexiconData } {
  const data: ImportLexiconData = { saved: new Map(), checks: new Map() }
  const events: Event[] = []
  let settings: Settings = {}
  let settingsHistory: SettingsHistory = { version: 1, records: [] }
  const recoveryLog: SettingsRecoveryEntry[] = []

  async function appendEvents(batch: readonly Event[], pair?: CapturePair, lexicon?: ImportLexiconData): Promise<void> {
    const copy = structuredClone(batch)
    const additions = prepareAppend(events, copy, scheduler, pair)
    if (lexicon) {
      const { saved, checks } = structuredClone(lexicon)
      for (const id of checks.keys()) {
        if (data.checks.has(id)) throw new Error('Duplicate imported check')
      }
      for (const [id, word] of saved) {
        const previous = data.saved.get(id)
        if (!previous || previous.version < word.version) data.saved.set(id, word)
      }
      for (const [id, check] of checks) data.checks.set(id, check)
    }
    for (const event of additions) events.push(event)
  }

  function commit(command: LinkCommand) {
    const result = prepareLinks(events, data, structuredClone(command), scheduler)
    if (!result) return 0
    for (const [id, check] of result.writes.checks) data.checks.set(id, check)
    for (const [id, word] of result.writes.saved) data.saved.set(id, word)
    for (const event of result.additions) events.push(event)
    return result.additions.length
  }

  function input(id: string) {
    const { notes, decks } = reduceEvents(events, scheduler)
    const note = notes.find(item => item.id === id)
    const deck = decks.find(item => item.id === note?.deckId)
    return note && deck && languagePack(deck.targetLanguageCode)?.clean(note.targetText, note.grammar)
  }

  const pending = new Map<string, RefreshCounts & { version: string }>()
  const lexiconStore: LexiconStore = {
    savedLexemes: async () => structuredClone([...data.saved.values()]),
    checks: async () => structuredClone(data.checks),
    writeLink: async change => !!commit(change),
    linkBatch: async (items, now) => items.length ? commit({ items, now }) : 0,
    async saveLexeme(value) {
      if ((data.saved.get(value.lexeme.id)?.version ?? '') > value.version) return false
      data.saved.set(value.lexeme.id, structuredClone(value))
      return true
    },
    async saveCheck(id, value) {
      if ((data.checks.get(id)?.version ?? '') > value.version || JSON.stringify(input(id)) !== JSON.stringify(value.cleanedText)) return false
      data.checks.set(id, structuredClone(value))
      return true
    },
    async discardCheck(id, expected) {
      if (input(id)?.kind === 'not-a-word' && JSON.stringify(data.checks.get(id)) === JSON.stringify(expected)) data.checks.delete(id)
    },
    async recordRefresh(language, version, { changed, newlyMatched, linked = 0, complete }) {
      const prior = pending.get(language)
      if (prior?.version === version) {
        changed += prior.changed
        newlyMatched += prior.newlyMatched
        linked += prior.linked ?? 0
      }
      if (!prior || prior.version <= version) {
        if (complete) pending.delete(language)
        else pending.set(language, { version, changed, newlyMatched, linked })
      }
      return { changed, newlyMatched, ...(linked && { linked }) }
    },
  }

  return {
    lexiconStore,
    readImportLexicon: () => structuredClone(data),
    async purge() {
      pending.clear()
      data.saved.clear()
      data.checks.clear()
      events.length = 0
      settings = {}
      settingsHistory = { version: 1, records: [] }
      recoveryLog.length = 0
    },
    async appendEvent(event) {
      return appendEvents([event])
    },
    appendEvents,
    async appendStudyChanges(prepare) {
      const changes = prepare(structuredClone(events), structuredClone([...data.saved.values()]), structuredClone(settings))
      if (changes.length) await appendEvents(changes)
    },
    async appendDeckChange(command, eventId, now) {
      events.push(prepareDeckChange(events, structuredClone(command), eventId, now, scheduler))
    },
    async appendNoteEdit(expected, edited, eventId, now) {
      const [expectedCopy, editedCopy] = structuredClone([expected, edited])
      events.push(prepareNoteEdit(events, expectedCopy!, editedCopy!, eventId, now, scheduler))
    },
    async appendNoteCardEdit(expected, edited, eventId, now, choices) {
      const result = prepareNoteCardEdit(events, settings, structuredClone(expected), structuredClone(edited), eventId, now, structuredClone(choices), scheduler)
      const history = recordSettings(settingsHistory.records, settings, result.settings, sources)
      events.push(...result.events)
      settings = result.settings
      settingsHistory = history
    },
    async appendNoteDeletion(expected, eventId, now) {
      events.push(prepareNoteDeletion(events, structuredClone(expected), eventId, now, scheduler))
    },
    async restoreBackup(backup, expected) {
      const copy = structuredClone(backup)
      const additions = verifyRestore({ events, settings, settingsHistory, savedLexemes: [...data.saved.values()] }, copy, expected, scheduler, sources)
      if (!additions) throw new StaleRestoreError()
      // Build everything that can fail first, then apply with steps that cannot throw.
      // A loop, not push(...events), so large backups stay under the argument limit.
      const records = [...settingsHistory.records, ...additions.history]
      settingsHistory = { version: 1, records }
      for (const item of additions.savedLexemes) data.saved.set(item.lexeme.id, item)
      for (const event of additions.events) events.push(event)
      settings = additions.settings
    },
    async readEvents() {
      return structuredClone(events)
    },
    async readLibrary() {
      const { notes, decks, cards, links, reviews } = reduceEvents(events, scheduler)
      return { notes, decks, cards, links, reviews }
    },
    async readNotes() {
      return reduceEvents(events, scheduler).notes
    },
    async readCards() {
      return reduceEvents(events, scheduler).cards
    },
    async readSettingsSnapshot() {
      return structuredClone({ settings, settingsHistory })
    },
    async readSettingsHistory() {
      return structuredClone(settingsHistory)
    },
    async readSettings() {
      return structuredClone(settings)
    },
    async writeSettings(value) {
      const next = structuredClone(value)
      settingsHistory = recordSettings(settingsHistory.records, settings, next, sources)
      settings = next
    },
    async updateSetting(update) {
      const next = updatedSettings(settings, structuredClone(update))
      if (!next) return false
      settingsHistory = recordSettings(settingsHistory.records, settings, next, sources)
      settings = next
      return true
    },
    async recoverStudySessionSettings(expected, replacement, id, timestamp) {
      const [expectedCopy, replacementCopy] = structuredClone([expected, replacement])
      const entry = prepareSettingsRecovery(settings, recoveryLog, expectedCopy!, replacementCopy!, id, timestamp)
      if (!entry) return false
      const nextSettings = { ...settings, studySession: replacementCopy! }
      settingsHistory = recordSettings(settingsHistory.records, settings, nextSettings, sources)
      recoveryLog.push(entry)
      settings = nextSettings
      return true
    },
    async readSettingsRecoveryLog() {
      return structuredClone(recoveryLog)
    },
  }
}
const sources = { now: systemClock.now, generate: cryptoIdGenerator.generate }
