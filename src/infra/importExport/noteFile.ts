import type { LanguagePair } from '../../core/model'
import { parseRows, readNotes } from './csv'
import type { NoteDelimiter } from './csv'

export type ImportDelimiter = NoteDelimiter | ';'
export interface ImportRow {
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

export function readNoteFile(text: string, selected?: ImportDelimiter): NoteFile {
  const delimiters: ImportDelimiter[] = selected ? [selected] : [',', '\t', ';']
  let rows: string[][] | undefined
  let delimiter: ImportDelimiter = delimiters[0]!
  let fallback: string[][] | undefined
  let syntaxError: unknown
  for (const candidate of delimiters) {
    let parsed: string[][]
    try { parsed = parseRows(text, candidate) } catch (error) { syntaxError ??= error; continue }
    fallback ??= parsed
    const names = parsed[0]!.map((cell) => cell.trim().toLowerCase())
    const appFile = names[0]?.startsWith('eidetic-notes-')
    if (appFile ? parsed[0]![0] === 'eidetic-notes-v2' && candidate !== ';' : names.includes('front') && names.includes('back')) {
      rows = parsed
      delimiter = candidate
      break
    }
  }
  if (!rows && syntaxError) throw syntaxError
  if (!rows) throw new Error(`Unrecognised header: ${(fallback?.[0] ?? []).join(', ')}. Expected front and back.`)
  if (rows.length === 1) throw new Error('The file has a header but no rows.')
  if (rows[0]![0] === 'eidetic-notes-v2') {
    const notes = readNotes(text, delimiter as NoteDelimiter)
    return { layout: 'app', delimiter, ignoredColumns: ['id', 'schemaVersion'], rows: notes.map((note, i) => ({ number: i + 2, targetText: note.targetText, meaning: note.meaning, pair: { targetLanguageCode: note.targetLanguageCode, baseLanguageCode: note.baseLanguageCode }, context: note.context, source: note.source, tags: note.tags })) }
  }
  const names = rows[0]!.map((cell) => cell.trim().toLowerCase())
  if (new Set(names).size !== names.length) throw new Error('Repeated column name in header.')
  const known = ['front', 'back', 'context', 'source']
  const column = (row: string[], name: string) => row[names.indexOf(name)] ?? ''
  return {
    layout: 'simple', delimiter,
    ignoredColumns: rows[0]!.filter((_, i) => !known.includes(names[i]!)),
    rows: rows.slice(1).map((row, i) => ({ number: i + 2, targetText: column(row, 'front'), meaning: column(row, 'back'), context: column(row, 'context'), source: column(row, 'source'), tags: [], ...(row.length > names.length ? { problem: 'Too many cells' } : {}) })).filter((row, i) => rows![i + 1]!.some((cell) => cell.trim())),
  }
}