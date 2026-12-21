import { classifyCoverage, cleaningRules } from '../../core/lexicon'
import type { Lexicon } from '../../core/ports/Lexicon'
import type { ImportCheck } from '../capture'
import type { ImportPlan } from './index'

export interface LinkPreview {
  checks: Map<number, ImportCheck>
  linked: number
  several: number
  none: number
  skipped: number
  confirmation: number
}

/** Use file row numbers, since two meanings of the same word are separate notes. */
export async function checkImport(
  plan: ImportPlan, language: string, lexicon: Lexicon, signal: AbortSignal,
): Promise<LinkPreview | 'offline' | 'unavailable'> {
  const clean = cleaningRules(language)
  if (!clean) return 'unavailable'
  const preview: LinkPreview = { checks: new Map(), linked: 0, several: 0, none: 0, skipped: 0, confirmation: 0 }
  let version: string | undefined
  for (const row of plan.notes) {
    if (signal.aborted) return 'unavailable'
    const cleanedText = clean(row.targetText, row.grammar)
    if (cleanedText.kind !== 'word') {
      preview.skipped++
      continue
    }
    const result = await lexicon.candidates(language, cleanedText)
    if (result.kind !== 'ok') return result.kind
    // A deployment mid-check must not mix two releases in one preview.
    if (version && result.version !== version) return 'unavailable'
    version = result.version
    const candidates = result.value
    const link = classifyCoverage(cleanedText, candidates).status === 'found'
    if (link) preview.linked++
    else if (candidates.length > 1) preview.several++
    else if (!candidates.length) preview.none++
    else preview.confirmation++
    preview.checks.set(row.number, {
      link, version, cleanedText, candidates, candidateIds: candidates.map(word => word.id),
    })
  }
  return preview
}
