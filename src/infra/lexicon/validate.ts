import { languagePack, validLexemeId, validIdentity, validLexiconVersion, validSourceDate, lexiconFileName, type Lexeme, type LexiconManifest } from '../../core/lexicon'

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function strings(value: unknown): value is string[] {
  return Array.isArray(value) && value.every(item => typeof item === 'string')
}

function count(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0
}

export function validManifest(data: unknown, language: string): data is LexiconManifest {
  if (!record(data) || data.language !== language || !validLexiconVersion(data.version)
    || typeof data.source !== 'string' || typeof data.licence !== 'string'
    || !record(data.counts) || !count(data.counts.noun) || !count(data.counts.verb) || !count(data.counts.adj)
    || !strings(data.split) || !record(data.files)) return false

  if (validSourceDate(data.version)) {
    if (data.sourceDate !== undefined || data.contentHash !== undefined) return false
  } else if (!validSourceDate(data.sourceDate) || typeof data.contentHash !== 'string'
    || !/^sha256:[a-f0-9]{64}$/.test(data.contentHash)) return false

  if (data.pluralFiles !== undefined) {
    const files = data.files
    if (!record(data.pluralFiles) || !Object.values(data.pluralFiles).every(keys =>
      strings(keys) && keys.every(key => Object.prototype.hasOwnProperty.call(files, key)))) return false
  }
  const split = new Set(data.split)
  const files = Object.entries(data.files)
  return files.length > 0 && data.split.every(key => /^[a-z_]{2}$/.test(key) && files.some(([name]) => name.startsWith(key + '-')))
    && files.every(([key, size]) => /^[a-z_]{2}(-[a-z_])?$/.test(key)
      && split.has(key.slice(0, 2)) === key.includes('-') && count(size) && size > 0)
}

function validCounterparts(item: Record<string, unknown>, language: string) {
  const ids = item.counterparts
  if (ids === undefined) return true
  if (item.pos !== 'noun' || (item.gender !== 'm' && item.gender !== 'f') || !strings(ids) || !ids.length) return false
  const suffix = item.gender === 'm' ? ':noun:f' : ':noun:m'
  return ids.every((id, i) => validLexemeId(id) && id.startsWith(language + ':') && id.endsWith(suffix)
    && id.split(':')[1] !== item.lemma && (!i || ids[i - 1]! < id))
}

export function validLexeme(item: unknown, language: string): item is Lexeme {
  const pack = languagePack(language)
  return !!pack && record(item) && validIdentity(pack, item) && validCounterparts(item, language)
    && record(item.forms) && Object.values(item.forms).every(strings) && strings(item.tags)
}

export function validFile(data: unknown, manifest: LexiconManifest, key: string): data is Lexeme[] {
  const split = new Set(manifest.split)
  const ids = new Set<string>()
  return Array.isArray(data) && data.length > 0 && data.every((item: unknown) => {
    if (!validLexeme(item, manifest.language) || lexiconFileName(item.lemma, split) !== key || ids.has(item.id)) return false
    ids.add(item.id)
    return true
  })
}
