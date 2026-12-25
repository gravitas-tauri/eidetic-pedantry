import type { NoteGrammar } from '../../core/grammar'
import { languages, type LanguagePair } from '../../core/model'
import { parseRows, readNotes } from './csv'
import type { CellPosition, NoteDelimiter } from './csv'

export type ImportDelimiter = NoteDelimiter | ';'
export interface ImportRow {
  grammar?: NoteGrammar
  compact?: string
  location?: string
  contextLocation?: string
  grammarPosition?: { line: number; character: number; field: number; name: string }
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
  const grammar = names.flatMap((name, i) => ['pos', 'grammar', 'part of speech'].includes(name) ? [i] : [])
  if (grammar.length > 1) return { error: 'Repeated grammar column. Use only one of grammar, pos or part of speech.' }
  const indices = [first?.index ?? target, second?.index ?? base, names.indexOf('context'), names.indexOf('source'), grammar[0] ?? -1] as const
  return { indices, headerPair, ignoredColumns: header.filter((_, i) => !indices.includes(i)) }
}

export function readNoteFile(text: string, selected?: ImportDelimiter): NoteFile {
  const delimiters: ImportDelimiter[] = selected ? [selected] : [',', '\t', ';']
  let headerError: string | undefined
  let singleColumnError: string | undefined
  let syntaxError: unknown
  for (const delimiter of delimiters) {
    let rows: string[][]
    const positions: CellPosition[][] = []
    try { rows = parseRows(text, delimiter, positions) } catch (error) {
      const firstLine = text.split(/\r?\n/, 1)[0]!
      if (firstLine.includes(delimiter) && (firstLine.startsWith('eidetic-notes-') || !('error' in simpleColumns(firstLine.split(delimiter))))) throw error
      syntaxError ??= error
      continue
    }
    const header = rows[0]!
    const location = (record: number, field: number) => {
      const point = positions[record]?.[field]
      return point && `Line ${point.line}, character ${point.character}, field ${field + 1}${header[field] ? ' (' + header[field] + ')' : ''}`
    }
    if (header[0]?.trim().toLowerCase().startsWith('eidetic-notes-')) {
      if ((header[0] !== 'eidetic-notes-v2' && header[0] !== 'eidetic-notes-v3') || delimiter === ';') {
        headerError = 'Invalid or unsupported note file header.'
        continue
      }
      if (rows.length === 1) throw new Error('The file has a header but no rows.')
      const notes = readNotes(text, delimiter)
      return { layout: 'app', delimiter, ignoredColumns: ['id', 'schemaVersion'], rows: notes.map((note, i) => ({ number: i + 2,
        location: location(i + 1, header.indexOf(note.grammar ? 'grammar' : 'targetText')),
        contextLocation: location(i + 1, header.indexOf('context')),
        targetText: note.targetText, grammar: note.grammar, meaning: note.meaning, pair: { targetLanguageCode: note.targetLanguageCode, baseLanguageCode: note.baseLanguageCode }, context: note.context, source: note.source, tags: note.tags })) }
    }
    const columns = simpleColumns(header)
    if ('error' in columns) {
      if (header.length > 1) headerError ??= columns.error
      else singleColumnError ??= columns.error
      continue
    }
    if (rows.length === 1) throw new Error('The file has a header but no rows.')
    const [target, base, context, source, grammar] = columns.indices
    return {
      layout: 'simple', delimiter, headerPair: columns.headerPair, ignoredColumns: columns.ignoredColumns,
      rows: rows.slice(1).flatMap((row, i) => row.some(cell => cell.trim()) ? [{
        number: i + 2, targetText: row[target] ?? '', meaning: row[base] ?? '',
        context: row[context] ?? '', source: row[source] ?? '', tags: [],
        contextLocation: location(i + 1, context),
        location: location(i + 1, !row[target]?.trim() ? target : !row[base]?.trim() ? base : target),
        ...(grammar >= 0 && row[grammar]?.trim() ? {
          compact: row[grammar],
          grammarPosition: { ...positions[i + 1]![grammar]!, field: grammar + 1, name: header[grammar]! },
        } : {}),
        ...(row.length !== header.length ? {
          problem: row.length > header.length ? 'Too many cells' : 'Too few cells',
          location: location(i + 1, Math.min(header.length, row.length)),
        } : {}),
      }] : []),
    }
  }
  // A different delimiter can make valid quoted cells look malformed.
  if (headerError) throw new Error(headerError)
  if (syntaxError) throw syntaxError
  throw new Error(singleColumnError)
}
