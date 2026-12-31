import {
  cleaningRules, languagePack, lexiconDirectory, lexiconFileName, matchesWord, normaliseLemma, rankCandidates,
  type CleanedText,
  type Lexeme, type LexiconManifest,
} from '../../core/lexicon'
import type { Lexicon, LexiconResult } from '../../core/ports/Lexicon'
import { validFile, validManifest } from './validate'

interface Options {
  fetch: typeof fetch
  online: () => boolean
  reportError: (operation: string, cause: unknown) => void
  baseUrl: string
  cacheStorage?: CacheStorage
}

const unavailable = { kind: 'unavailable' } as const
const offline = { kind: 'offline' } as const

/** Share concurrent reads. Only validated files stay in the session cache. */
export function fetchLexicon({ fetch, online, reportError, baseUrl, cacheStorage }: Options): Lexicon {
  const manifests = new Map<string, LexiconManifest>()
  const pending = new Map<string, Promise<LexiconResult<LexiconManifest>>>()
  const files = new Map<string, Promise<LexiconResult<Lexeme[]> | 'missing'>>()

  function failure(error: unknown) {
    if (!online()) return offline
    reportError('Load lexicon', error)
    return unavailable
  }

  // Workbox can cache a malformed HTTP 200 before the app validates its body.
  async function evict(path: string, olderThan?: string) {
    if (!cacheStorage) return
    try {
      const cache = await cacheStorage.open('eidetic-lexicon-files')
      const prefix = baseUrl + 'lexicon/' + path
      if (!olderThan) {
        await cache.delete(prefix)
        return
      }
      for (const request of await cache.keys()) {
        const name = new URL(request.url).pathname
        if (name.startsWith(prefix) && name.slice(prefix.length).split('/')[0]! < lexiconDirectory(olderThan)) {
          await cache.delete(request)
        }
      }
    } catch (error) {
      reportError('Clean lexicon cache', error)
    }
  }

  async function loadManifest(language: string): Promise<LexiconResult<LexiconManifest>> {
    try {
      const url = `${baseUrl}lexicon/${language}/manifest.json`
      const response = online() ? await fetch(url, { cache: 'no-cache' })
        : await (await cacheStorage?.open('eidetic-lexicon-manifests'))?.match(url)
      if (!response) return offline
      if (!response.ok) return failure(new Error(`Lexicon manifest HTTP ${response.status}`))
      const value: unknown = await response.json()
      if (!validManifest(value, language)) return failure(new Error('Invalid lexicon manifest'))
      const previous = manifests.get(language)
      if (previous && value.version < previous.version) return unavailable
      if (previous && previous.version !== value.version) {
        for (const path of files.keys()) if (path.startsWith(language + '/')) files.delete(path)
      }
      if (previous?.version !== value.version) void evict(language + '/', value.version)
      manifests.set(language, value)
      return { kind: 'ok', version: value.version, value }
    } catch (error) {
      return failure(error)
    }
  }

  async function manifest(language: string): Promise<LexiconResult<LexiconManifest>> {
    if (!cleaningRules(language)) return unavailable
    // A cached index supports lookup but cannot confirm the latest publication.
    if (!online()) {
      if (!manifests.has(language)) await loadManifest(language)
      return offline
    }
    const current = pending.get(language)
    if (current) return current
    const read = loadManifest(language).finally(() => pending.delete(language))
    pending.set(language, read)
    return read
  }

  async function loadFile(path: string, index: LexiconManifest, key: string) {
    try {
      const url = baseUrl + 'lexicon/' + path
      const response = online() ? await fetch(url)
        : await (await cacheStorage?.open('eidetic-lexicon-files'))?.match(url)
      if (!response) return offline
      if (response.status === 404) return 'missing' as const
      if (!response.ok) return failure(new Error(`Lexicon file HTTP ${response.status}`))
      const value: unknown = await response.json()
      if (!validFile(value, index, key)) {
        await evict(path)
        return failure(new Error('Invalid lexicon file'))
      }
      return { kind: 'ok', version: index.version, value } as const
    } catch (error) {
      await evict(path)
      return failure(error)
    }
  }

  async function lookup(language: string, query: Extract<CleanedText, { kind: 'word' }>, retry = false): Promise<LexiconResult<Lexeme[]>> {
    let index = manifests.get(language)
    if (!index || retry || pending.has(language)) {
      const result = await manifest(language)
      index = manifests.get(language)
      if (!index || result.kind === 'unavailable') return result.kind === 'offline' ? offline : unavailable
    }
    const pack = languagePack(language)!
    const key = lexiconFileName(query.lemma, new Set(index.split))
    const extra = query.hints.plural ? index.pluralFiles?.[normaliseLemma(query.lemma)] : undefined
    const keys = new Set([key, ...(Array.isArray(extra) ? extra : [])])
    const matches: Lexeme[] = []
    for (const file of keys) {
      if (!Object.prototype.hasOwnProperty.call(index.files, file)) continue
      const path = `${language}/${lexiconDirectory(index.version)}/${file}.json`
      const read = files.get(path) ?? loadFile(path, index, file)
      files.set(path, read)
      const result = await read
      if (result === 'missing' || result.kind !== 'ok') {
        if (files.get(path) === read) files.delete(path)
        if (result !== 'missing') return result
        // Restart the whole lookup so that partial matches never span versions.
        return retry ? failure(new Error('Lexicon file HTTP 404')) : lookup(language, query, true)
      }
      for (const entry of result.value) if (matchesWord(entry, pack, query)) matches.push(entry)
    }
    const ranked = rankCandidates(matches, query.hints, { pack, text: query.lemma })
    return { kind: 'ok', version: index.version, value: structuredClone(ranked) }
  }

  return {
    manifest,
    currentManifest: language => manifests.get(language),
    async candidates(language, cleaned) {
      if (cleaned.kind !== 'word') return unavailable
      return lookup(language, cleaned)
    },
    async lexeme(id) {
      const [language, lemma] = id.split(':')
      if (!language || !lemma) return unavailable
      const result = await lookup(language, { kind: 'word', lemma, hints: {} })
      if (result.kind !== 'ok') return result
      return { ...result, value: result.value.find(entry => entry.id === id) ?? null }
    },
  }
}
