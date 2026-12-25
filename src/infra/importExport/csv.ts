import { validGrammar } from '../../core/grammar'
import type { Note, LanguagePair } from '../../core/model'
import { validPair } from '../../core/model'

export type FileNote = Omit<Note, 'deckId'> & LanguagePair

/** Supported cell separators. The caller must select the same separator for reading and writing. */
export type NoteDelimiter = ',' | '\t'

const previousHeader = ['eidetic-notes-v2', 'id', 'schemaVersion', 'targetText', 'meaning', 'targetLanguageCode', 'baseLanguageCode', 'context', 'source', 'tags']
const header = ['eidetic-notes-v3', ...previousHeader.slice(1), 'grammar']
const keys = new Set(header.slice(1))

function checkDelimiter(delimiter: NoteDelimiter): void {
  if (delimiter !== ',' && delimiter !== '\t') throw new Error('Unsupported delimiter')
}

export interface CellPosition { line: number; character: number }

export function parseRows(text: string, delimiter: NoteDelimiter | ';', positions?: CellPosition[][]): string[][] {
  const rows: string[][] = []
  let row: string[] = []
  let cell = ''
  let state: 'start' | 'plain' | 'quoted' | 'closed' = 'start'
  let endedRow = false
  let line = 1
  let character = 1
  const mark = () => {
    if (positions) (positions[rows.length] ??= [])[row.length] = { line, character }
  }
  mark()
  const finishRecord = () => {
    row.push(cell)
    if (positions) positions[rows.length]![row.length] = { line, character }
    rows.push(row)
  }
  const syntaxError = (message: string) => {
    const name = rows[0]?.[row.length]
    return new Error(`Invalid note record ${rows.length + 1}: ${message}. Line ${line}, character ${character}, field ${row.length + 1}${name ? ' (' + name + ')' : ''}`)
  }
  for (let i = 0; i < text.length; i++) {
    const ch = text[i]!
    endedRow = false
    const start = i
    if (state === 'quoted') {
      if (ch === '"') {
        if (text[i + 1] === '"') { cell += '"'; i++ } else state = 'closed'
      } else cell += ch
    } else if (ch === delimiter) {
      row.push(cell); cell = ''; state = 'start'
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r') {
        if (text[i + 1] !== '\n') throw syntaxError('Bare carriage return outside quoted field')
        i++
      }
      finishRecord(); row = []; cell = ''; state = 'start'; endedRow = true
    } else if (ch === '"' && state === 'start') {
      if (positions) positions[rows.length]![row.length]!.character++
      state = 'quoted'
    } else {
      if (ch === '"' || state === 'closed') throw syntaxError('Invalid quoted field')
      cell += ch; state = 'plain'
    }
    if (ch === '\n' || (ch === '\r' && (i !== start || text[i + 1] !== '\n'))) {
      line++
      character = 1
    } else if (!/[\uDC00-\uDFFF]/.test(ch)) character += i - start + 1
    if (state === 'start') mark()
  }
  if (state === 'quoted') throw syntaxError('Unterminated quoted field')
  if (!endedRow) finishRecord()
  return rows
}

function encodeCell(value: string, delimiter: NoteDelimiter): string {
  return value.includes(delimiter) || /["\r\n]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value
}

function validateNote(note: FileNote): void {
  if (!note || typeof note !== 'object' || Array.isArray(note) || Reflect.ownKeys(note).some((key) => typeof key !== 'string' || !keys.has(key))) throw new Error('Invalid note fields')
  if (typeof note.id !== 'string' || typeof note.targetText !== 'string' || typeof note.meaning !== 'string' || !validPair(note) || typeof note.schemaVersion !== 'number' || !Number.isFinite(note.schemaVersion)) throw new Error('Invalid note values')
  if ('grammar' in note && !validGrammar(note.grammar, note.targetLanguageCode)) throw new Error('Invalid note grammar')
  if (('context' in note && typeof note.context !== 'string') || ('source' in note && typeof note.source !== 'string') || !Array.isArray(note.tags) || !Array.from(note.tags).every((tag) => typeof tag === 'string')) throw new Error('Invalid optional fields or tags')
}

/**
 * Write notes as version 3 CSV (default) or TSV. The exact header is
 * `eidetic-notes-v3,id,schemaVersion,targetText,meaning,targetLanguageCode,baseLanguageCode,context,source,tags,grammar`
 * (with the selected delimiter); the first cell of each data row is empty.
 * Optional strings are JSON strings or `null` when absent; tags are a JSON
 * string array. Schema versions use canonical JavaScript number spelling
 * (including `-0`); non-finite numbers are rejected. Cells use doubled quotes
 * and CRLF records. Invalid notes,
 * unknown properties and unsupported delimiters throw instead of losing data.
 * This exports notes only, not cards, scheduling, decks or review history.
 * Spreadsheet programs may interpret cells beginning with formula characters.
 */
export function writeNotes(notes: readonly FileNote[], delimiter: NoteDelimiter = ','): string {
  checkDelimiter(delimiter)
  const rows = [header]
  for (const note of notes) {
    validateNote(note)
    rows.push(['', note.id, Object.is(note.schemaVersion, -0) ? '-0' : String(note.schemaVersion), note.targetText, note.meaning, note.targetLanguageCode, note.baseLanguageCode, JSON.stringify(note.context ?? null), JSON.stringify(note.source ?? null), JSON.stringify(note.tags), JSON.stringify(note.grammar ?? null)])
  }
  return rows.map((row) => row.map((cell) => encodeCell(cell, delimiter)).join(delimiter)).join('\r\n') + '\r\n'
}

/**
 * Read the exact version 2 and 3 note formats; this is not
 * a generic spreadsheet importer. Accepts LF or CRLF records, with or without
 * a final terminator. Throws on malformed syntax, headers, rows or values;
 * syntax and record errors include the 1-based logical record number (header
 * included) and original message. Syntax errors include a 1-based column and
 * character position on the physical line (one past the end for unterminated
 * fields); value errors identify the column where possible. No partial results
 * are returned. The delimiter defaults to CSV.
 */
export function readNotes(text: string, delimiter: NoteDelimiter = ','): FileNote[] {
  checkDelimiter(delimiter)
  const positions: CellPosition[][] = []
  const rows = parseRows(text, delimiter, positions)
  const expected = rows[0]?.[0] === previousHeader[0] ? previousHeader : header
  if (rows[0]?.length !== expected.length || !expected.every((value, i) => rows[0]?.[i] === value)) throw new Error('Invalid or unsupported note file header')
  return rows.slice(1).map((row, index) => {
    let column: string | undefined
    try {
      if (row.length !== expected.length || row[0] !== '') {
        // noinspection ExceptionCaughtLocallyJS
        throw new Error('Invalid row')
      }
      const [, id, version, targetText, meaning, targetLanguageCode, baseLanguageCode, contextText, sourceText, tagsText] = row as [string, string, string, string, string, string, string, string, string, string]
      column = 'schemaVersion'
      if (!/^-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?$/.test(version)) {
        // noinspection ExceptionCaughtLocallyJS
        throw new Error('Invalid schema version')
      }
      const schemaVersion = Number(version)
      if (!Number.isFinite(schemaVersion) || (version !== String(schemaVersion) && version !== '-0')) {
        // noinspection ExceptionCaughtLocallyJS
        throw new Error('Non-canonical schema version')
      }
      column = 'context'
      const context: unknown = JSON.parse(contextText)
      if (context !== null && typeof context !== 'string') {
        // noinspection ExceptionCaughtLocallyJS
        throw new Error('Invalid encoded values')
      }
      column = 'source'
      const source: unknown = JSON.parse(sourceText)
      if (source !== null && typeof source !== 'string') {
        // noinspection ExceptionCaughtLocallyJS
        throw new Error('Invalid encoded values')
      }
      column = 'tags'
      const tags: unknown = JSON.parse(tagsText)
      if (!Array.isArray(tags) || !tags.every((tag) => typeof tag === 'string')) {
        // noinspection ExceptionCaughtLocallyJS
        throw new Error('Invalid encoded values')
      }
      const note: FileNote = { id, schemaVersion, targetText, meaning, targetLanguageCode, baseLanguageCode, tags }
      if (context !== null) note.context = context
      if (source !== null) note.source = source
      if (expected === header) {
        column = 'grammar'
        const grammar: unknown = JSON.parse(row[10]!)
        if (grammar !== null) {
          if (!validGrammar(grammar, targetLanguageCode)) {
            // noinspection ExceptionCaughtLocallyJS
            throw new Error('Invalid note grammar')
          }
          note.grammar = grammar
        }
      }
      column = undefined
      validateNote(note)
      return note
    } catch (error) {
      const field = column ? expected.indexOf(column) : Math.min(row.length, expected.length)
      const point = positions[index + 1]?.[field]
      const location = point ? `. Line ${point.line}, character ${point.character}, field ${field + 1}` : ''
      throw Object.assign(new Error(`Invalid note record ${index + 2}: ${error instanceof Error ? error.message : String(error)}${column ? ` (column ${column})` : ''}${location}`), { cause: error })
    }
  })
}