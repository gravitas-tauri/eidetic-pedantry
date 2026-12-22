import { canonicalLexeme, cleaningRules } from '../../core/lexicon'
import type { Note } from '../../core/model'
import type { Lexicon } from '../../core/ports/Lexicon'
import type { LexiconStore, RefreshCounts } from '../../core/ports/LexiconStore'

export interface RefreshResult extends RefreshCounts {
  complete: boolean
}

/** A file failure leaves its records untouched. Completed transactions survive a retry. */
export async function refreshLexicon(
  language: string, version: string, notes: readonly Note[], lexicon: Lexicon, store: LexiconStore,
): Promise<RefreshResult> {
  const clean = cleaningRules(language)
  const progress = { complete: false, changed: 0, newlyMatched: 0 }
  if (!clean) return progress
  for (const saved of await store.savedLexemes()) {
    if (!saved.lexeme.id.startsWith(language + ':') || saved.version === version) continue
    if (saved.version > version) return progress
    const result = await lexicon.lexeme(saved.lexeme.id)
    // A deployment mid-refresh can change both the manifest and the file layout.
    // Never stamp a record with a version we didn't read.
    if (result.kind !== 'ok' || result.version !== version) return progress
    const lexeme = result.value ?? saved.lexeme
    const inLexicon = result.value !== null
    if (!await store.saveLexeme({ lexeme, version, inLexicon })) return progress
    if (inLexicon !== saved.inLexicon ||
      JSON.stringify(canonicalLexeme(lexeme)) !== JSON.stringify(canonicalLexeme(saved.lexeme))) progress.changed++
  }

  const checks = await store.checks()
  for (const note of notes) {
    const cleanedText = clean(note.targetText, note.grammar)
    const previous = checks.get(note.id)
    if (previous && previous.version > version) return progress
    if (cleanedText.kind !== 'word') {
      if (previous) await store.discardCheck(note.id, previous)
      continue
    }
    const unchanged = JSON.stringify(previous?.cleanedText) === JSON.stringify(cleanedText)
    if (previous?.version === version && unchanged && (!previous.candidateIds.length || previous.candidates)) continue

    const result = await lexicon.candidates(language, cleanedText)
    if (result.kind !== 'ok' || result.version !== version) return progress
    const candidateIds = result.value.map(entry => entry.id)
    if (!await store.saveCheck(note.id, { version, cleanedText, candidateIds, candidates: result.value })) continue
    if (unchanged && previous?.candidateIds.length === 0 && candidateIds.length) progress.newlyMatched++
  }
  progress.complete = true
  return progress
}
