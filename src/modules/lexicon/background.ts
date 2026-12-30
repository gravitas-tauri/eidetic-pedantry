import { reactive, ref } from 'vue'
import type { LinkEvent } from '../../core/events'
import { cleaningRules } from '../../core/lexicon'
import { languageName, type Note } from '../../core/model'
import type { Lexicon } from '../../core/ports/Lexicon'
import type { LexiconStore } from '../../core/ports/LexiconStore'
import type { Storage } from '../../core/storage'
import { reportError } from '../../shared/reportError'
import { refreshLexicon } from './refresh'

interface Status {
  language: string
  name: string
  version?: string
  sourceDate?: string
  updated?: boolean
  credit: string
  message: string
}

export function backgroundChecks(storage: Pick<Storage, 'readLibrary'>, store: LexiconStore, lexicon: Lexicon, sources?: { generate(): string, now(): string }) {
  const statuses = reactive<Status[]>([])
  const busy = ref(false)
  const failed = ref(false)
  const verified = new Set<string>()
  let queued = false
  let stopped = false

  async function localVersion(language: string, notes: readonly Note[]) {
    const versions = (await store.savedLexemes())
      .filter(item => item.lexeme.id.startsWith(language + ':')).map(item => item.version)
    const checks = await store.checks()
    for (const note of notes) {
      const check = checks.get(note.id)
      if (check) versions.push(check.version)
    }
    return versions.sort()[0]
  }

  function defer(status: Status) {
    verified.delete(status.language)
    status.updated = false
    status.message = 'Could not check for updates.'
  }

  async function checkLanguage(status: Status, notes: readonly Note[], force: boolean, links: ReadonlyMap<string, LinkEvent>) {
    const { language } = status
    const updating = force || !verified.has(language)
    if (!status.version) status.version = await localVersion(language, notes)
    if (stopped) return
    let cached = false
    if (updating) {
      verified.delete(language)
      const index = await lexicon.manifest(language)
      cached = index.kind === 'offline'
      if (index.kind === 'unavailable') return defer(status)
    }

    // One restart handles a deployment during lookup. Revisit earlier records
    // so the panel only announces success for a consistent version.
    for (let pass = 0; pass < 2 && !stopped; pass++) {
      const index = lexicon.currentManifest(language)
      if (!index || (status.version && index.version < status.version)) return defer(status)
      const result = await refreshLexicon(language, index.version, notes, lexicon, store, sources && { ...sources, links })
      const counts = updating || pass > 0 || !result.complete
        ? await store.recordRefresh(language, index.version, cached ? { ...result, complete: false } : result)
        : result
      if (cached || !result.complete) {
        if (lexicon.currentManifest(language)?.version !== index.version) continue
        return defer(status)
      }
      if (updating || pass > 0) {
        const { changed, newlyMatched } = counts
        status.updated = !!status.version && status.version < index.version
        status.message = changed || newlyMatched
          ? `${changed} linked word${changed === 1 ? '' : 's'} changed. ${newlyMatched} more note${newlyMatched === 1 ? '' : 's'} can be linked.`
          : 'Up to date.'
        status.version = index.version
        status.sourceDate = index.sourceDate
        status.credit = index.licence
        verified.add(language)
      }
      if (counts.linked) {
        const summary = status.message === 'Up to date.' || !updating ? '' : status.message + ' '
        status.message = summary + counts.linked + (counts.linked === 1 ? ' note linked.' : ' notes linked.')
      }
      return
    }
    defer(status)
  }

  async function check(force = true) {
    if (stopped) return
    if (busy.value) {
      if (!force) queued = true
      return
    }
    busy.value = true
    failed.value = false
    try {
      const { decks, notes, links } = await storage.readLibrary()
      const languages = new Set(decks.map(deck => deck.targetLanguageCode).filter(code => cleaningRules(code)))
      const previous = [...statuses]
      statuses.splice(0, statuses.length, ...Array.from(languages, language =>
        previous.find(item => item.language === language) ?? {
          language, name: languageName(language) ?? language, credit: 'Wiktionary contributors · CC BY-SA 4.0', message: '',
        }))
      for (const status of statuses) {
        if (stopped) return
        const { language } = status
        const ids = new Set(decks.filter(deck => deck.targetLanguageCode === language).map(deck => deck.id))
        const selected = notes.filter(note => ids.has(note.deckId))
        await checkLanguage(status, selected, force, links)
      }
    } catch (error) {
      if (!stopped) {
        failed.value = true
        reportError('Check local lexicon data', error)
      }
    } finally {
      busy.value = false
      if (queued) {
        queued = false
        void check(false)
      }
    }
  }

  return reactive({ statuses, busy, failed, check, stop() { stopped = true } })
}
