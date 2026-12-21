import { lexemeId, lexiconFileName, type Lexeme, type LexiconManifest } from '../../core/lexicon'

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
  if (!record(data) || data.language !== language || typeof data.version !== 'string'
    || !/^\d{4}-\d{2}-\d{2}$/.test(data.version)
    || typeof data.source !== 'string' || typeof data.licence !== 'string'
    || !record(data.counts) || !count(data.counts.noun) || !count(data.counts.verb) || !count(data.counts.adj)
    || !strings(data.split) || !record(data.files)) return false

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

export function validFile(data: unknown, manifest: LexiconManifest, key: string): data is Lexeme[] {
  const split = new Set(manifest.split)
  const ids = new Set<string>()
  return Array.isArray(data) && data.length > 0 && data.every((item: unknown) => {
    if (!record(item)) return false
    const { id, pos, lemma, gender, forms, tags } = item
    if (typeof lemma !== 'string' || !lemma.trim() || lexiconFileName(lemma, split) !== key
      || (pos !== 'noun' && pos !== 'verb' && pos !== 'adj')
      || (gender !== undefined && gender !== 'm' && gender !== 'f' && gender !== 'mf')
      || (pos === 'noun') !== (gender !== undefined)
      || id !== lexemeId(manifest.language, lemma, pos, gender) || ids.has(id)
      || !record(forms) || !Object.values(forms).every(strings) || !strings(tags)) return false
    ids.add(id)
    return true
  })
}
