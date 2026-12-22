import type { NoteGrammar } from '../../core/grammar'
import { languages, type LanguagePair } from '../../core/model'
import { parseRows, readNotes } from './csv'
import type { NoteDelimiter } from './csv'

export type ImportDelimiter = NoteDelimiter | ';'
export interface ImportRow {
  grammar?: NoteGrammar
  number: number
  targetText: string
  meaning: string
  context?: string
  source?: string
  tags: string[]
  pair?: LanguagePair
  problem?: string
}
export interface NoteFile {
  layout: 'simple' | 'app'
  delimiter: ImportDelimiter
  ignoredColumns: string[]
  headerPair?: LanguagePair
  rows: ImportRow[]
}

export function decodeNoteFile(bytes: Uint8Array): string {
  let encoding = 'utf-8'
  let offset = 0
  if (bytes[0] === 0xff && bytes[1] === 0xfe) { encoding = 'utf-16le'; offset = 2 }
  else if (bytes[0] === 0xfe && bytes[1] === 0xff) { encoding = 'utf-16be'; offset = 2 }
  else if (bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf) offset = 3
  let text: string
  try {
    text = new TextDecoder(encoding, { fatal: true }).decode(bytes.subarray(offset))
  } catch {
    throw new Error('Unsupported encoding. Save the file as UTF-8.')
  }
  if (text.includes('\0')) throw new Error('Unsupported encoding. Save the file as UTF-8.')
  return text
}

function simpleColumns(header: string[]) {
  const names = header.map(cell => cell.trim().toLowerCase())
  const columns = names.flatMap((name, index) => {
    const language = languages.find(item => item.code === name || item.name.toLowerCase() === name)
    return language ? [{ index, code: language.code }] : []
  })
  const target = names.indexOf('target')
  const base = names.indexOf('base')
  const [first, second] = columns
  const hint = 'Use target and base, or two different languages (for example fr,de or French,German).'
  const found = `Found: ${header.join(', ')}.`
  if (new Set(names).size !== names.length) return { error: `Repeated column name. ${found} ${hint}` }
  let headerPair: LanguagePair | undefined
  if (target >= 0 || base >= 0) {
    if (target < 0 || base < 0 || columns.length) return { error: `${found} ${hint}` }
  } else {
    if (!first || !second || columns.length !== 2) return { error: `${found} ${hint}` }
    if (first.code === second.code) return { error: `Repeated language. ${found} ${hint}` }
    headerPair = { targetLanguageCode: first.code, baseLanguageCode: second.code }
  }
  const indices = [first?.index ?? target, second?.index ?? base, names.indexOf('context'), names.indexOf('source')] as const
  return { indices, headerPair, ignoredColumns: header.filter((_, i) => !indices.includes(i)) }
}

export function readNoteFile(text: string, selected?: ImportDelimiter): NoteFile {
  const delimiters: ImportDelimiter[] = selected ? [selected] : [',', '\t', ';']
  let headerError: string | undefined
  let singleColumnError: string | undefined
  let syntaxError: unknown
  for (const delimiter of delimiters) {
    let rows: string[][]
    try { rows = parseRows(text, delimiter) } catch (error) { syntaxError ??= error; continue }
    const header = rows[0]!
    if (header[0]?.trim().toLowerCase().startsWith('eidetic-notes-')) {
      if ((header[0] !== 'eidetic-notes-v2' && header[0] !== 'eidetic-notes-v3') || delimiter === ';') {
        headerError = 'Invalid or unsupported note file header.'
        continue
      }
      if (rows.length === 1) throw new Error('The file has a header but no rows.')
      const notes = readNotes(text, delimiter)
      return { layout: 'app', delimiter, ignoredColumns: ['id', 'schemaVersion'], rows: notes.map((note, i) => ({ number: i + 2, targetText: note.targetText, grammar: note.grammar, meaning: note.meaning, pair: { targetLanguageCode: note.targetLanguageCode, baseLanguageCode: note.baseLanguageCode }, context: note.context, source: note.source, tags: note.tags })) }
    }
    const columns = simpleColumns(header)
    if ('error' in columns) {
      if (header.length > 1) headerError ??= columns.error
      else singleColumnError ??= columns.error
      continue
    }
    if (rows.length === 1) throw new Error('The file has a header but no rows.')
    const [target, base, context, source] = columns.indices
    return {
      layout: 'simple', delimiter, headerPair: columns.headerPair, ignoredColumns: columns.ignoredColumns,
      rows: rows.slice(1).flatMap((row, i) => row.some(cell => cell.trim()) ? [{
        number: i + 2, targetText: row[target] ?? '', meaning: row[base] ?? '',
        context: row[context] ?? '', source: row[source] ?? '', tags: [],
        ...(row.length > header.length ? { problem: 'Too many cells' } : {}),
      }] : []),
    }
  }
  // A different delimiter can make valid quoted cells look malformed.
  if (headerError) throw new Error(headerError)
  if (syntaxError) throw syntaxError
  throw new Error(singleColumnError)
}
