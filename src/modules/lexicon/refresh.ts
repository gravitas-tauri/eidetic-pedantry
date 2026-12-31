import type { LinkEvent } from '../../core/events'
import type { AutomaticLink, LexiconCheck } from '../../core/ports/LexiconStore'
import { grammarDecision } from '../../core/lexicon/decision'
import { canonicalLexeme, languagePack } from '../../core/lexicon'
import type { Note } from '../../core/model'
import type { Lexicon } from '../../core/ports/Lexicon'
import type { LexiconStore, RefreshCounts } from '../../core/ports/LexiconStore'

export interface RefreshResult extends RefreshCounts {
  complete: boolean
}

/** A file failure leaves its records untouched. Completed transactions survive a retry. */
export async function refreshLexicon(
  language: string, version: string, notes: readonly Note[], lexicon: Lexicon, store: LexiconStore,
  auto?: { links: ReadonlyMap<string, LinkEvent>, generate(): string, now(): string },
): Promise<RefreshResult> {
  const pack = languagePack(language)
  const progress: RefreshResult = { complete: false, changed: 0, newlyMatched: 0 }
  if (!pack) return progress
  let complete = true
  for (const saved of await store.savedLexemes()) {
    if (!saved.lexeme.id.startsWith(language + ':') || saved.version === version) continue
    if (saved.version > version) return progress
    const result = await lexicon.lexeme(saved.lexeme.id)
    // A deployment mid-refresh can change both the manifest and the file layout.
    // Never stamp a record with a version we didn't read.
    if (result.kind === 'offline') { complete = false; continue }
    if (result.kind !== 'ok' || result.version !== version) return progress
    const lexeme = result.value ?? saved.lexeme
    const inLexicon = result.value !== null
    if (!await store.saveLexeme({ lexeme, version, inLexicon })) return progress
    if (inLexicon !== saved.inLexicon ||
      JSON.stringify(canonicalLexeme(lexeme)) !== JSON.stringify(canonicalLexeme(saved.lexeme))) progress.changed++
  }

  const checks = await store.checks()
  const batch: AutomaticLink[] = []
  function stage(note: Note, check: LexiconCheck) {
    if (!auto || !pack || grammarDecision(pack, note, auto.links.get(note.id), undefined, check).kind !== 'automatic') return false
    batch.push({ note, check, id: auto.generate() })
    return true
  }
  async function finish(complete: boolean) {
    if (auto && batch.length) progress.linked = await store.linkBatch(batch, auto.now())
    progress.complete = complete
    return progress
  }
  for (const note of notes) {
    const cleanedText = pack.clean(note.targetText, note.grammar)
    const previous = checks.get(note.id)
    if (previous && previous.version > version) return finish(false)
    if (cleanedText.kind !== 'word') {
      if (previous) await store.discardCheck(note.id, previous)
      continue
    }
    const unchanged = JSON.stringify(previous?.cleanedText) === JSON.stringify(cleanedText)
    if (previous?.version === version && unchanged && (!previous.candidateIds.length || previous.candidates)) {
      stage(note, previous)
      continue
    }

    const result = await lexicon.candidates(language, cleanedText)
    if (result.kind === 'offline') { complete = false; continue }
    if (result.kind !== 'ok' || result.version !== version) return finish(false)
    const candidateIds = result.value.map(entry => entry.id)
    const check = { version, cleanedText, candidateIds, candidates: result.value }
    if (stage(note, check)) continue
    if (!await store.saveCheck(note.id, check)) continue
    if (unchanged && previous?.candidateIds.length === 0 && candidateIds.length) progress.newlyMatched++
  }
  return finish(complete)
}
