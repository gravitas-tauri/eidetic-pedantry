import type { Note } from '../../core/model'

/** Supported cell separators. The caller must select the same separator for reading and writing. */
export type NoteDelimiter = ',' | '\t'

const header = ['eidetic-notes-v1', 'id', 'schemaVersion', 'front', 'back', 'languageCode', 'context', 'source', 'tags']
const keys = new Set(header.slice(1))

function checkDelimiter(delimiter: NoteDelimiter): void {
  if (delimiter !== ',' && delimiter !== '\t') throw new Error('Unsupported delimiter')
}

function parseRows(text: string, delimiter: NoteDelimiter): string[][] {
  const rows: string[][] = []
  let row: string[] = []
  let cell = ''
  let state: 'start' | 'plain' | 'quoted' | 'closed' = 'start'
  let endedRow = false
  const syntaxError = (message: string) => new Error(`Invalid note record ${rows.length + 1}: ${message}`)
  for (let i = 0; i < text.length; i++) {
    const ch = text[i]!
    endedRow = false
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
      row.push(cell); rows.push(row); row = []; cell = ''; state = 'start'; endedRow = true
    } else if (ch === '"' && state === 'start') {
      state = 'quoted'
    } else {
      if (ch === '"' || state === 'closed') throw syntaxError('Invalid quoted field')
      cell += ch; state = 'plain'
    }
  }
  if (state === 'quoted') throw syntaxError('Unterminated quoted field')
  if (!endedRow) { row.push(cell); rows.push(row) }
  return rows
}

function encodeCell(value: string, delimiter: NoteDelimiter): string {
  return value.includes(delimiter) || /["\r\n]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value
}

function validateNote(note: Note): void {
  if (!note || typeof note !== 'object' || Array.isArray(note) || Reflect.ownKeys(note).some((key) => typeof key !== 'string' || !keys.has(key))) throw new Error('Invalid note fields')
  if (typeof note.id !== 'string' || typeof note.front !== 'string' || typeof note.back !== 'string' || typeof note.languageCode !== 'string' || typeof note.schemaVersion !== 'number' || !Number.isFinite(note.schemaVersion)) throw new Error('Invalid note values')
  if (('context' in note && typeof note.context !== 'string') || ('source' in note && typeof note.source !== 'string') || !Array.isArray(note.tags) || !Array.from(note.tags).every((tag) => typeof tag === 'string')) throw new Error('Invalid optional fields or tags')
}

/**
 * Write notes as version 1 CSV (default) or TSV. The exact header is
 * `eidetic-notes-v1,id,schemaVersion,front,back,languageCode,context,source,tags`
 * (with the selected delimiter); the first cell of each data row is empty.
 * Optional strings are JSON strings or `null` when absent; tags are a JSON
 * string array. Schema versions use canonical JavaScript number spelling
 * (including `-0`); non-finite numbers are rejected. Cells use doubled quotes
 * and CRLF records. Invalid notes,
 * unknown properties and unsupported delimiters throw instead of losing data.
 * This exports notes only, not cards, scheduling, decks or review history.
 * Spreadsheet programs may interpret cells beginning with formula characters.
 */
export function writeNotes(notes: readonly Note[], delimiter: NoteDelimiter = ','): string {
  checkDelimiter(delimiter)
  const rows = [header]
  for (const note of notes) {
    validateNote(note)
    rows.push(['', note.id, Object.is(note.schemaVersion, -0) ? '-0' : String(note.schemaVersion), note.front, note.back, note.languageCode, JSON.stringify(note.context ?? null), JSON.stringify(note.source ?? null), JSON.stringify(note.tags)])
  }
  return rows.map((row) => row.map((cell) => encodeCell(cell, delimiter)).join(delimiter)).join('\r\n') + '\r\n'
}

/**
 * Read the exact version 1 format produced by {@link writeNotes}; this is not
 * a generic spreadsheet importer. Accepts LF or CRLF records, with or without
 * a final terminator. Throws on malformed syntax, headers, rows or values;
 * syntax and record errors include the 1-based logical record number (header
 * included) and original message; no partial results are returned. The
 * delimiter defaults to CSV.
 */
export function readNotes(text: string, delimiter: NoteDelimiter = ','): Note[] {
  checkDelimiter(delimiter)
  const rows = parseRows(text, delimiter)
  if (rows[0]?.length !== header.length || !header.every((value, i) => rows[0]?.[i] === value)) throw new Error('Invalid or unsupported note file header')
  return rows.slice(1).map((row, index) => {
    try {
      if (row.length !== header.length || row[0] !== '') throw new Error('Invalid row')
      const [, id, version, front, back, languageCode, contextText, sourceText, tagsText] = row as [string, string, string, string, string, string, string, string, string]
      if (!/^-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?$/.test(version)) throw new Error('Invalid schema version')
      const schemaVersion = Number(version)
      if (!Number.isFinite(schemaVersion) || (version !== String(schemaVersion) && version !== '-0')) throw new Error('Non-canonical schema version')
      const context: unknown = JSON.parse(contextText)
      const source: unknown = JSON.parse(sourceText)
      const tags: unknown = JSON.parse(tagsText)
      if ((context !== null && typeof context !== 'string') || (source !== null && typeof source !== 'string') || !Array.isArray(tags) || !tags.every((tag) => typeof tag === 'string')) throw new Error('Invalid encoded values')
      const note: Note = { id, schemaVersion, front, back, languageCode, tags }
      if (context !== null) note.context = context
      if (source !== null) note.source = source
      validateNote(note)
      return note
    } catch (error) {
      throw Object.assign(new Error(`Invalid note record ${index + 2}: ${error instanceof Error ? error.message : String(error)}`), { cause: error })
    }
  })
}