import { compactHints, languagePack, mergeHints, targetContent, type NoteGrammar } from '../../core/grammar'
import { samePair, type Note, type LanguagePair } from '../../core/model'

export interface ImportRow {
  // A paired expansion uses the negative source number for its second output.
  outputId?: number
  grammar?: NoteGrammar
  compact?: string
  location?: string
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

export interface ImportPlan {
  removals: { removed: ImportRow; kept?: ImportRow; reason: string }[]
  changes: string[]
  verify: Map<number, { lemma: string; forms: [string, string][] }>
  verifiedPlan: (verified: Set<number>) => ImportPlan
  notes: ImportRow[]
  duplicates: number
  problems: { number: number; reason: string }[]
}

export function swapLanguages(pair: LanguagePair): LanguagePair {
  return { targetLanguageCode: pair.baseLanguageCode, baseLanguageCode: pair.targetLanguageCode }
}

function location(row: ImportRow, offset = 0) {
  const point = row.grammarPosition
  if (!point) return row.location ? row.location + ': ' : ''
  const lines = row.compact!.slice(0, offset).split(/\r?\n/)
  const character = (lines.length === 1 ? point.character : 1) + [...lines[lines.length - 1]!].length
  return `Line ${point.line + lines.length - 1}, character ${character}, field ${point.field} (${point.name}): `
}

function interpret(row: ImportRow, pair: LanguagePair, plan: ImportPlan, verified: Set<number>): ImportRow[] {
  const pack = languagePack(pair.targetLanguageCode)
  const parsed = row.compact ? compactHints(pack, row.compact) : { hints: undefined }
  const fail = (reason: string, offset = 0) => {
    plan.problems.push({ number: row.number, reason: location(row, offset) + reason })
    return []
  }
  if ('error' in parsed && parsed.error) return fail(parsed.error, parsed.offset)
  const explicit = 'hints' in parsed ? parsed.hints : undefined
  const nouns = pack?.pairedNouns?.(row.targetText)
  const translations = languagePack(pair.baseLanguageCode)?.pairedNouns?.(row.meaning)
  if (nouns && translations) {
    if (explicit && (explicit.pos !== 'noun' || explicit.gender || explicit.number === 'pl')) return fail('Conflicting paired noun hints')
    const outputs = (['m', 'f'] as const).map((gender, i) => ({
      ...row, outputId: i ? -row.number : row.number, targetText: nouns[gender], meaning: translations[gender],
      grammar: { ...explicit, pos: 'noun' as const, gender },
    }))
    plan.changes.push(`Row ${row.number}: ${row.targetText} → ${outputs.map(n => n.targetText + ' — ' + n.meaning).join(' / ')}${row.context ? ' (shared context)' : ''}`)
    return outputs
  }
  const adjective = pack?.adjectiveAlternatives?.(row.targetText)
  if (adjective && explicit && explicit.pos !== 'adj') return fail('Conflicting adjective hints')
  if (adjective && verified.has(row.number)) {
    plan.changes.push(`Row ${row.number}: ${row.targetText} → ${adjective.lemma}`)
    return [{ ...row, targetText: adjective.lemma, grammar: { pos: 'adj', ...explicit } }]
  }
  if (adjective) plan.verify.set(row.number, adjective)
  const content = targetContent(pair.targetLanguageCode, row.targetText)
  const cleaned = pack?.clean(content.targetText, content.grammar)
  const textbookVerb = cleaned?.kind === 'word' && pack?.textbookVerb?.(content.targetText)
  const unresolved = content.targetText.includes('/') && !textbookVerb
  if (pack && (adjective || nouns || unresolved)) {
    plan.changes.push(`Row ${row.number}: Kept original text — ${row.targetText}`)
    return [{ ...row, grammar: { ...explicit, literal: 'yes' } }]
  }
  const embedded: NoteGrammar = {}
  if (textbookVerb) embedded.pos = 'verb'
  if (cleaned?.kind === 'word' && cleaned.hints.reflexive) {
    embedded.pos = 'verb'
    embedded.reflexive = 'yes'
  }
  const combined = mergeHints(content.grammar, embedded)
  if (typeof combined === 'string') return fail(combined)
  const grammar = mergeHints(combined, explicit)
  if (typeof grammar === 'string') return fail(grammar)
  if (content.targetText !== row.targetText) plan.changes.push(`Row ${row.number}: ${row.targetText} → ${content.targetText}`)
  return [{ ...row, ...content, grammar: Object.keys(grammar).length ? grammar : undefined }]
}

function key(row: Pick<ImportRow, 'targetText' | 'meaning'>) {
  return JSON.stringify([row.targetText.trim().normalize('NFC'), row.meaning.trim().normalize('NFC')])
}

function completeness(row: ImportRow) {
  return Object.keys(row.grammar ?? {}).length * 3 + Number(!!row.context) + Number(!!row.source)
}

function consolidate(group: ImportRow[], existing: Note[] | undefined, plan: ImportPlan) {
  const best = group.reduce((a, b) => completeness(b) > completeness(a) ? b : a)
  let hints = best.grammar
  const tags = new Set<string>()
  let context = best.context
  let source = best.source
  for (const row of group) {
    const merged = mergeHints(hints, row.grammar)
    if (typeof merged === 'string' || (context && row.context && context !== row.context)) {
      plan.problems.push({ number: row.number, reason: location(row) + (typeof merged === 'string' ? merged : 'Conflicting contexts') + ' in rows ' + group.map(r => r.number).join(', ') })
      return
    }
    if (Object.keys(merged).length) hints = merged
    context ??= row.context
    source ??= row.source
    for (const tag of row.tags) tags.add(tag)
  }
  for (const note of existing ?? []) {
    if (typeof mergeHints(hints, note.grammar) === 'string') {
      plan.problems.push({ number: best.number, reason: 'Conflicting grammar with existing note: ' + best.targetText })
      return
    }
  }
  const kept = existing ? undefined : { ...best, context, source, grammar: hints, tags: [...tags] }
  if (kept) plan.notes.push(kept)
  for (const removed of group) {
    if (kept && removed === best) continue
    const reason = existing ? 'Already in deck' : completeness(best) > completeness(removed) ? 'More complete' : 'First on tie'
    plan.removals.push({ removed, kept, reason })
  }
}

export function planImport(rows: readonly ImportRow[], existingNotes: readonly Note[], pair: LanguagePair | null, headerPair?: LanguagePair, ignoreGrammar = false, verified = new Set<number>()): ImportPlan {
  const result: ImportPlan = {
    notes: [], duplicates: 0, problems: [], removals: [], changes: [], verify: new Map(),
    verifiedPlan: evidence => planImport(rows, existingNotes, pair, headerPair, ignoreGrammar, evidence),
  }
  const existing = new Map<string, Note[]>()
  for (const note of existingNotes) {
    const id = key(note)
    if (!existing.has(id)) existing.set(id, [])
    existing.get(id)!.push(note)
  }
  const groups = new Map<string, ImportRow[]>()
  const swap = headerPair && pair && samePair(swapLanguages(headerPair), pair)
  for (const input of rows) {
    const row = {
      ...input, targetText: (swap ? input.meaning : input.targetText).trim(),
      meaning: (swap ? input.targetText : input.meaning).trim(),
      context: input.context?.trim() || undefined, source: input.source?.trim() || undefined,
      compact: swap && ignoreGrammar ? undefined : input.compact,
    }
    const reason = row.problem || (!row.targetText || !row.meaning ? 'Target text and meaning are required'
      : pair && row.pair && !samePair(row.pair, pair) ? 'Language pair does not match the deck'
        : swap && row.compact ? 'Ignore grammar column before reversing languages' : '')
    if (reason) {
      result.problems.push({ number: row.number, reason: (row.location ? row.location + ': ' : '') + reason })
      continue
    }
    for (const output of pair && !row.pair ? interpret(row, pair, result, verified) : [row]) {
      const id = key(output)
      if (!groups.has(id)) groups.set(id, [])
      groups.get(id)!.push(output)
    }
  }
  for (const [id, group] of groups) consolidate(group, existing.get(id), result)
  result.duplicates = result.removals.length
  return result
}
