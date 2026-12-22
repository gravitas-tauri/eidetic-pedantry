import { targetContent, type NoteGrammar } from '../../core/grammar'
import { samePair, type Note, type LanguagePair } from '../../core/model'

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

export interface ImportPlan {
  notes: ImportRow[]
  duplicates: number
  problems: { number: number; reason: string }[]
}

export function swapLanguages(pair: LanguagePair): LanguagePair {
  return { targetLanguageCode: pair.baseLanguageCode, baseLanguageCode: pair.targetLanguageCode }
}

export function planImport(rows: readonly ImportRow[], existingNotes: readonly Note[], pair: LanguagePair | null, headerPair?: LanguagePair): ImportPlan {
  const key = (targetText: string, meaning: string) => JSON.stringify([targetText.trim().normalize('NFC'), meaning.trim().normalize('NFC')])
  const seen = new Set(existingNotes.map((note) => key(note.targetText, note.meaning)))
  const result: ImportPlan = { notes: [], duplicates: 0, problems: [] }
  const swap = headerPair && pair && samePair(swapLanguages(headerPair), pair)
  for (const input of rows) {
    const row = swap ? { ...input, targetText: input.meaning, meaning: input.targetText } : input
    const reason = row.problem || (!row.targetText.trim() || !row.meaning.trim() ? 'Target text and meaning are required' : '') || (pair && row.pair && !samePair(row.pair, pair) ? 'Language pair does not match the deck' : '')
    if (reason) { result.problems.push({ number: row.number, reason }); continue }
    const content = pair && !row.pair ? targetContent(pair.targetLanguageCode, row.targetText, row.grammar) : { targetText: row.targetText.trim() }
    const value = key(content.targetText, row.meaning)
    if (seen.has(value)) { result.duplicates++; continue }
    seen.add(value)
    result.notes.push({ ...row, ...content, meaning: row.meaning.trim(), context: row.context?.trim() || undefined, source: row.source?.trim() || undefined })
  }
  return result
}