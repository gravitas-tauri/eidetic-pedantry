import type { Note } from '../../core/model'

export interface ImportRow {
  number: number
  front: string
  back: string
  context?: string
  source?: string
  tags: string[]
  languageCode?: string
  problem?: string
}

export interface ImportPlan {
  notes: ImportRow[]
  duplicates: number
  problems: { number: number; reason: string }[]
}

export function planImport(rows: readonly ImportRow[], existingNotes: readonly Note[], language: string | null): ImportPlan {
  const key = (front: string, back: string) => JSON.stringify([front.trim().normalize('NFC'), back.trim().normalize('NFC')])
  const seen = new Set(existingNotes.map((note) => key(note.front, note.back)))
  const result: ImportPlan = { notes: [], duplicates: 0, problems: [] }
  for (const row of rows) {
    const reason = row.problem || (!row.front.trim() || !row.back.trim() ? 'Front and back are required' : '') || (language && row.languageCode !== undefined && row.languageCode !== language ? 'Language does not match the deck' : '')
    if (reason) { result.problems.push({ number: row.number, reason }); continue }
    const value = key(row.front, row.back)
    if (seen.has(value)) { result.duplicates++; continue }
    seen.add(value)
    result.notes.push({ ...row, front: row.front.trim(), back: row.back.trim(), context: row.context?.trim() || undefined, source: row.source?.trim() || undefined })
  }
  return result
}