import { automaticMatch } from '../../core/lexicon/decision'
import { languagePack } from '../../core/lexicon'
import type { Lexicon } from '../../core/ports/Lexicon'
import type { ImportCheck } from '../capture'
import type { ImportPlan } from './index'

export interface LinkPreview {
  plan: ImportPlan
  checks: Map<number, ImportCheck>
  linked: number
  several: number
  none: number
  skipped: number
  confirmation: number
}

/** Verify alternatives before deduplication, then check each retained output independently. */
export async function checkImport(
  plan: ImportPlan, language: string, lexicon: Lexicon, signal: AbortSignal,
): Promise<LinkPreview | 'offline' | 'unavailable'> {
  const pack = languagePack(language)
  if (!pack) return 'unavailable'
  const clean = pack.clean
  const preview: LinkPreview = { plan, checks: new Map(), linked: 0, several: 0, none: 0, skipped: 0, confirmation: 0 }
  let version: string | undefined
  if (plan.problems.length) return preview
  const verified = new Set<number>()
  for (const [number, { lemma, forms }] of plan.verify) {
    if (signal.aborted) return 'unavailable'
    const evidence = await lexicon.candidates(language, clean(lemma, { pos: 'adj' }))
    if (evidence.kind !== 'ok') return evidence.kind
    if (version && version !== evidence.version) return 'unavailable'
    version = evidence.version
    const matching = evidence.value.filter(word => word.pos === 'adj' && word.lemma === lemma &&
      forms.every(([key, spelling]) => word.forms[key]?.includes(spelling)))
    if (matching.length === 1) verified.add(number)
  }
  if (verified.size) preview.plan = plan.verifiedPlan(verified)
  if (preview.plan.problems.length) return preview
  for (const row of preview.plan.notes) {
    if (signal.aborted) return 'unavailable'
    const cleanedText = clean(row.targetText, row.grammar)
    // Older app exports can predate the literal marker.
    const expression = pack.extract(row.targetText).targetText
    if (pack.hasAlternatives(expression) || cleanedText.kind !== 'word') {
      preview.skipped++
      continue
    }
    const result = await lexicon.candidates(language, cleanedText)
    if (result.kind !== 'ok') return result.kind
    // A deployment mid-check must not mix two releases in one preview.
    if (version && result.version !== version) return 'unavailable'
    version = result.version
    const candidates = result.value
    const match = automaticMatch(pack, row.targetText, row.grammar, candidates)
    const link = match.kind === 'single'
    if (link) preview.linked++
    else if (match.kind === 'several') preview.several++
    else if (match.kind === 'none') preview.none++
    else preview.confirmation++
    preview.checks.set(row.outputId ?? row.number, {
      selectedId: link ? match.word.id : undefined,
      link, version, cleanedText, candidates, candidateIds: candidates.map(word => word.id),
    })
  }
  return preview
}
