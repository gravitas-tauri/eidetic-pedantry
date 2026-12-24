import { formEvents } from '../../core/storage/formCards'
import { nextTimestamp, type ImportLexiconData } from '../../core/storage'
import { reduceEvents, type Event } from '../../core/events'
import { cleaningRules, sameGrammar, type CleanedText } from '../../core/lexicon'
import type { Scheduler } from '../../core/scheduler'
import type { LexiconCheck, LexiconStore, RefreshCounts, SavedLexeme } from '../../core/ports/LexiconStore'

const saved = 'savedLexemes'
export { saved as savedLexemeStore }
const checks = 'lexiconChecks'

export const lexiconStores = [saved, checks]

/** Queue these writes inside the same transaction as the new notes. */
export function writeImportLexicon(transaction: IDBTransaction, data: ImportLexiconData) {
  const words = transaction.objectStore(saved)
  const results = transaction.objectStore(checks)
  for (const [id, check] of data.checks) results.add(check, id)
  for (const [id, word] of data.saved) {
    const current = words.get(id)
    current.onsuccess = () => {
      if (!current.result || current.result.version < word.version) words.put(word, id)
    }
  }
}

export function upgradeLexiconStores(db: IDBDatabase) {
  db.createObjectStore(saved)
  db.createObjectStore(checks)
}

export function createLexiconStore(db: IDBDatabase, events: string, settings: string, scheduler: Scheduler): LexiconStore {
  // The log is append-only. Check its length under the write lock so a batch
  // of lookups can reuse one projection until any window commits an event.
  let snapshot: { count: number, inputs: Map<string, CleanedText> } | undefined

  function updateCheck(id: string, expected: LexiconCheck, discard: boolean): Promise<boolean> {
    const copy = structuredClone(expected)
    return new Promise((resolve, reject) => {
      const transaction = db.transaction([events, checks], 'readwrite')
      const log = transaction.objectStore(events)
      const store = transaction.objectStore(checks)
      const current = store.get(id)
      const count = log.count()
      let written = false
      let failure: unknown

      function apply(input: CleanedText | undefined) {
        if (discard) {
          if (input?.kind !== 'not-a-word' || JSON.stringify(current.result) !== JSON.stringify(copy)) return
          store.delete(id)
        } else {
          if (current.result?.version > copy.version || JSON.stringify(input) !== JSON.stringify(copy.cleanedText)) return
          store.put(copy, id)
        }
        written = true
      }

      count.onsuccess = () => {
        if (snapshot?.count === count.result) {
          apply(snapshot.inputs.get(id))
          return
        }
        const read = log.getAll()
        read.onsuccess = () => {
          try {
            const { decks, notes } = reduceEvents(read.result as Event[], scheduler)
            const rules = new Map(decks.map(deck => [deck.id, cleaningRules(deck.targetLanguageCode)]))
            const inputs = new Map<string, CleanedText>()
            for (const note of notes) {
              const clean = rules.get(note.deckId)
              if (clean) inputs.set(note.id, clean(note.targetText, note.grammar))
            }
            snapshot = { count: count.result, inputs }
            apply(inputs.get(id))
          } catch (error) {
            failure = error
            transaction.abort()
          }
        }
      }
      transaction.oncomplete = () => resolve(written)
      transaction.onabort = () => reject(failure ?? transaction.error ?? new Error('Lexicon check write aborted'))
    })
  }

  return {
    writeFormChoices(change) {
      const expected = structuredClone(change)
      return new Promise((resolve, reject) => {
        const transaction = db.transaction([events, saved], 'readwrite')
        const log = transaction.objectStore(events)
        const current = transaction.objectStore(saved).get(expected.saved.lexeme.id)
        const read = log.getAll()
        let written = false
        let failure: unknown
        read.onsuccess = () => {
          try {
            const additions = formEvents(read.result, scheduler, expected, current.result)
            if (!additions) return
            for (const event of additions) log.add(event)
            written = true
          } catch (error) {
            failure = error
            transaction.abort()
          }
        }
        transaction.oncomplete = () => resolve(written)
        transaction.onabort = () => reject(failure ?? transaction.error ?? new Error('Form choice write aborted'))
      })
    },
    writeLink(change) {
      const { event, expectedId, targetText, grammar, version } = structuredClone(change)
      return new Promise((resolve, reject) => {
        const transaction = db.transaction([events, saved, checks], 'readwrite')
        const log = transaction.objectStore(events)
        const words = transaction.objectStore(saved)
        const check = transaction.objectStore(checks).get(event.noteId)
        const previous = event.type === 'noteLinked' ? words.get(event.lexemeId) : undefined
        const read = log.getAll()
        let written = false
        let failure: unknown
        read.onsuccess = () => {
          try {
            const history: Event[] = read.result
            const { notes, links, decks } = reduceEvents(history, scheduler)
            const note = notes.find(item => item.id === event.noteId)
            if (!note || note.targetText !== targetText || !sameGrammar(note.grammar, grammar) || links.get(note.id)?.id !== expectedId) return
            if (event.type === 'noteLinked') {
              const current: LexiconCheck | undefined = check.result
              const lexeme = current?.candidates?.find(item => item.id === event.lexemeId)
              const deck = decks.find(item => item.id === note.deckId)!
              const input = cleaningRules(deck.targetLanguageCode)?.(targetText, note.grammar)
              if (!lexeme || !current || current.version !== version || previous?.result?.version > current.version
                || input?.kind !== 'word' || JSON.stringify(input) !== JSON.stringify(current.cleanedText)) return
              words.put({ lexeme, version, inLexicon: true }, lexeme.id)
            }
            const timestamp = nextTimestamp(history, event.id, event.timestamp)
            const addition = { ...event, timestamp }
            reduceEvents([...history, addition], scheduler)
            log.add(addition)
            written = true
          } catch (error) {
            failure = error
            transaction.abort()
          }
        }
        transaction.oncomplete = () => resolve(written)
        transaction.onabort = () => reject(failure ?? transaction.error ?? new Error('Link write aborted'))
      })
    },
    recordRefresh(language, version, { changed, newlyMatched, complete }) {
      // Only incomplete updates need a record. Use a separate key so pending
      // counts survive reopening without entering settings exports.
      const key = ['lexiconRefresh', language]
      return new Promise((resolve, reject) => {
        const transaction = db.transaction(settings, 'readwrite')
        const store = transaction.objectStore(settings)
        const read = store.get(key)
        const totals = { changed, newlyMatched }
        read.onsuccess = () => {
          const pending: (RefreshCounts & { version: string }) | undefined = read.result
          if (pending && pending.version > version) return
          if (pending?.version === version) {
            totals.changed += pending.changed
            totals.newlyMatched += pending.newlyMatched
          }
          if (!complete && (totals.changed || totals.newlyMatched)) {
            store.put({ version, ...totals }, key)
          } else if (pending) {
            store.delete(key)
          }
        }
        transaction.oncomplete = () => resolve(totals)
        transaction.onabort = () => reject(transaction.error ?? new Error('Lexicon refresh count write aborted'))
      })
    },
    savedLexemes() {
      return new Promise((resolve, reject) => {
        const transaction = db.transaction(saved)
        const records = transaction.objectStore(saved).getAll()
        transaction.oncomplete = () => resolve(records.result)
        transaction.onabort = () => reject(transaction.error ?? new Error('Saved lexeme read aborted'))
      })
    },
    checks() {
      return new Promise((resolve, reject) => {
        const transaction = db.transaction(checks)
        const store = transaction.objectStore(checks)
        const keys = store.getAllKeys()
        const values = store.getAll()
        transaction.oncomplete = () => resolve(new Map(keys.result.map((key, index) => [String(key), values.result[index]])))
        transaction.onabort = () => reject(transaction.error ?? new Error('Lexicon check read aborted'))
      })
    },
    async discardCheck(id, expected) {
      await updateCheck(id, expected, true)
    },
    saveCheck: (id, value) => updateCheck(id, value, false),
    saveLexeme(value: SavedLexeme) {
      const copy = structuredClone(value)
      return new Promise((resolve, reject) => {
        const transaction = db.transaction(saved, 'readwrite')
        const store = transaction.objectStore(saved)
        const current = store.get(copy.lexeme.id)
        let written = false
        current.onsuccess = () => {
          if (current.result?.version > copy.version) return
          store.put(copy, copy.lexeme.id)
          written = true
        }
        transaction.oncomplete = () => resolve(written)
        transaction.onabort = () => reject(transaction.error ?? new Error('Lexicon write aborted'))
      })
    },
  }
}
