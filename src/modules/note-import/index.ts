import { compactHints, languagePack, mergeHints, type NoteGrammar } from '../../core/grammar'
import { samePair, type Note, type LanguagePair } from '../../core/model'

export interface ImportRow {
  // A paired expansion uses the negative source number for its second output.
  outputId?: number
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
  if (!point || !row.compact) return row.location ? row.location + ': ' : ''
  const lines = row.compact.slice(0, offset).split(/\r?\n/)
  const character = (lines.length === 1 ? point.character : 1) + [...lines[lines.length - 1]!].length
  return `Line ${point.line + lines.length - 1}, character ${character}, field ${point.field} (${point.name}): `
}

function interpret(row: ImportRow, pair: LanguagePair, plan: ImportPlan, verified: Set<number>): ImportRow[] {
  const pack = languagePack(pair.targetLanguageCode)
  const parsed = row.compact ? compactHints(pack, row.compact) : { hints: undefined }
  const fail = (reason: string, offset?: number) => {
    let details = ''
    if (offset === undefined) {
      const key = reason.match(/^Conflicting (gender|number)$/)?.[1]
      const token = key && row.compact?.split('.').find(value =>
        pack?.fields.some(field => field.key === key && Object.prototype.hasOwnProperty.call(field.choices, value.trim().toLowerCase())))
      if (token && row.compact) offset = row.compact.indexOf('.' + token) + 1 + token.length - token.trimStart().length
      details = ' — ' + (row.compact ? row.compact + ' · ' + (row.location ?? '') + ': ' : '') + row.targetText
    }
    plan.problems.push({ number: row.number, reason: location(row, offset) + reason + details })
    return []
  }
  if ('error' in parsed && parsed.error) return fail(parsed.error, parsed.offset)
  const explicit = 'hints' in parsed ? parsed.hints : undefined
  function expressionHints(expression: { targetText: string; grammar?: NoteGrammar }) {
    const embedded: NoteGrammar = {}
    if (pack?.textbookVerb?.(expression.targetText)) embedded.pos = 'verb'
    const cleaned = pack?.clean(expression.targetText, expression.grammar)
    if (pack?.reflexiveExpression?.(expression.targetText) || (cleaned?.kind === 'word' && cleaned.hints.reflexive)) {
      embedded.pos = 'verb'
      embedded.reflexive = 'yes'
    }
    return mergeHints(expression.grammar, embedded)
  }
  let conflict: string | undefined
  const nouns = pack?.pairedNouns?.(row.targetText, reason => { conflict = reason })
  if (conflict) return fail(conflict)
  const translations = languagePack(pair.baseLanguageCode)?.pairedNouns?.(row.meaning)
  if (nouns && explicit && (explicit.pos !== 'noun' || (explicit.gender && explicit.gender !== 'mf') || explicit.number === 'pl')) return fail('Conflicting paired noun hints')
  if (nouns && translations) {
    for (const targetText of [nouns.m, nouns.f]) {
      const hints = expressionHints({ targetText, grammar: { pos: 'noun' } })
      if (typeof hints === 'string') return fail(hints)
    }
    const outputs = (['m', 'f'] as const).map((gender, i) => ({
      ...row, outputId: i ? -row.number : row.number, targetText: nouns[gender], meaning: translations[gender],
      grammar: { ...explicit, pos: 'noun' as const, gender, ...nouns.hints?.[gender] },
    }))
    plan.changes.push(`Row ${row.number}: ${row.targetText} — ${row.meaning} → ${outputs.map(n => n.targetText + ' — ' + n.meaning).join(' / ')}${row.context ? ' (shared context)' : ''}`)
    return outputs
  }
  const adjective = pack?.adjectiveAlternatives?.(row.targetText)
  if (adjective && explicit && explicit.pos !== 'adj') return fail('Conflicting adjective hints')
  if (adjective && verified.has(row.number)) {
    plan.changes.push(`Row ${row.number}: ${row.targetText} → ${adjective.lemma}`)
    return [{ ...row, targetText: adjective.lemma, grammar: { pos: 'adj', ...explicit } }]
  }
  if (adjective) plan.verify.set(row.number, adjective)
  const content = pack?.extract(row.targetText.trim(), reason => { conflict = reason }) ?? { targetText: row.targetText.trim() }
  if (conflict) return fail(conflict)
  const textbookVerb = pack?.textbookVerb?.(content.targetText)
  const unresolved = content.targetText.includes('/') && textbookVerb !== 'single'
  if (pack && (adjective || nouns || unresolved)) {
    // Compare each alternative with the column, never with its sibling.
    // Adjective labels describe individual forms within one paradigm.
    if (!adjective) {
      // Keep slashes inside parenthesised annotations intact, including m./f.
      const parts = row.targetText.split(/\/(?![^()]*\))/u)
      for (const part of parts) {
        const alternative = pack.extract(part.trim(), reason => { conflict = reason })
        if (conflict) return fail(conflict)
        const hints = expressionHints(alternative)
        if (typeof hints === 'string') return fail(hints)
        const merged = mergeHints(hints, explicit)
        if (typeof merged === 'string') return fail(merged)
      }
    }
    plan.changes.push(`Row ${row.number}: Kept original text — ${row.targetText}`)
    return [{ ...row, grammar: { ...explicit, literal: 'yes' } }]
  }
  const combined = expressionHints(content)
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
  return Number(!!row.context) + Number(!!row.source)
}

function consolidate(group: ImportRow[], existing: Note[] | undefined, plan: ImportPlan) {
  // Compare distinct field sets once. The language pack bounds their number.
  const sets = new Map<string, string[]>()
  const keys = group.map(row => {
    const fields = Object.keys(row.grammar ?? {}).sort()
    const key = fields.join(',')
    sets.set(key, fields)
    return key
  })
  const dominated = new Set<string>()
  for (const [key, fields] of sets) {
    for (const other of sets.values()) {
      if (other.length > fields.length && fields.every(field => other.includes(field))) dominated.add(key)
    }
  }
  const candidates = group.filter((_, i) => !dominated.has(keys[i]!))
  const best = candidates.reduce((a, b) => completeness(b) > completeness(a) ? b : a)
  const format = best.pair ? 'app' : 'simple'
  let hints = best.grammar
  const tags = new Set<string>()
  let context = best.context
  let source = best.source
  for (const row of group) {
    const merged = mergeHints(hints, row.grammar, format)
    if (typeof merged === 'string' || (context && row.context && context !== row.context)) {
      const reason = typeof merged === 'string' ? location(row) + merged
        : (row.contextLocation ? row.contextLocation + ': ' : '') + 'Conflicting contexts'
      const details = typeof merged === 'string'
        ? group.filter(r => r.grammar).map(r => location(r) + JSON.stringify(r.grammar))
        : group.filter(r => r.context).map(r => (r.contextLocation ?? 'Row ' + r.number) + ': ' + r.context)
      plan.problems.push({ number: row.number, reason: reason + ' in rows ' + group.map(r => r.number).join(', ') + ' · ' + details.join(' · ') })
      return
    }
    if (Object.keys(merged).length) hints = merged
    context ??= row.context
    source ??= row.source
    for (const tag of row.tags) tags.add(tag)
  }
  for (const note of existing ?? []) {
    const merged = mergeHints(hints, note.grammar, 'app')
    if (typeof merged === 'string') {
      const details = [
        ...group.map(r => location(r) + JSON.stringify(r.grammar ?? {})),
        ...(existing ?? []).map(n => 'Note ' + n.id + ': ' + JSON.stringify(n.grammar ?? {})),
      ]
      plan.problems.push({ number: best.number, reason: 'Conflicting grammar with existing note: ' + best.targetText + ' — ' + merged + ' · ' + details.join(' · ') })
      return
    }
    hints = merged
  }
  const kept = existing ? undefined : { ...best, context, source, grammar: hints, tags: [...tags] }
  if (kept) plan.notes.push(kept)
  for (const [i, removed] of group.entries()) {
    if (kept && removed === best) continue
    const reason = existing ? 'Already in deck' : dominated.has(keys[i]!) || completeness(best) > completeness(removed) ? 'More complete' : 'First on tie'
    const sources = existing?.map(note => note.source).filter(Boolean).join(', ')
    plan.removals.push({ removed, kept, reason: sources ? reason + ' — ' + sources : reason })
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
