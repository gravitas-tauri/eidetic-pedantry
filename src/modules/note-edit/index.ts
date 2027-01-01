import { remainingHints, rerankCheck } from '../../core/lexicon/decision'
import { StaleNoteError } from '../../core/storage'
import { languagePack, sameGrammar, targetContent, type LanguagePack, type NoteGrammar } from '../../core/grammar'
import type { Lexeme } from '../../core/lexicon'
import type { ImportCheck } from '../capture'
import { readWords, type Linking } from '../lexicon'
import { parseNoteTags } from '../../core/model/noteTags'
import type { Note } from '../../core/model'
import type { Clock } from '../../core/ports/Clock'
import type { IdGenerator } from '../../core/ports/IdGenerator'
import type { NoteCardChoice, Storage } from '../../core/storage'

export { default as NoteDetails } from './NoteDetails.vue'

export interface NoteEditServices {
  lexicon?: import('../../core/ports/Lexicon').Lexicon
  linking?: Linking
  storage: Storage
  clock: Clock
  ids: IdGenerator
}

export interface NoteEditInput {
  deckId?: string
  tagText?: string
  targetText: string
  grammar?: NoteGrammar
  meaning: string
  context: string
  source: string
}

export type NoteSnapshot = Readonly<Omit<Note, 'tags'>> & { readonly tags: readonly string[] }

function snapshot(note: Note): NoteSnapshot {
  const copy = structuredClone(note)
  function freeze(value: unknown): void {
    if (value !== null && typeof value === 'object' && !Object.isFrozen(value)) {
      Object.values(value).forEach(freeze)
      Object.freeze(value)
    }
  }
  freeze(copy)
  return copy
}

/** Load an independent, immutable baseline, or null when the note is missing. */
export async function loadNote(noteId: string, services: NoteEditServices) {
  const library = await services.storage.readLibrary()
  const { notes, decks, cards, links } = library
  const note = notes.find(item => item.id === noteId)
  if (!note) return null
  const deck = decks.find(item => item.id === note.deckId)
  return {
    note: snapshot(note),
    decision: links.get(noteId),
    word: services.linking ? (await readWords(services.linking, { ...library, notes: [note] }))[0] : undefined,
    deck,
    cardCount: cards.filter(card => card.noteId === noteId).length,
  }
}

/** Apply supported fields to `original`. Throws with an explanation for the person if they are incomplete or contradictory. */
export function applyNoteInput(original: NoteSnapshot, input: NoteEditInput, language: string, word?: Lexeme) {
  const hints = { ...('grammar' in input ? input.grammar : original.grammar) }
  if (input.targetText.trim() !== original.targetText) delete hints.literal
  const content = targetContent(language, input.targetText, Object.keys(hints).length ? hints : undefined)
  if (content.error) throw new Error(content.error)
  const { targetText } = content
  const pack = languagePack(language)
  const grammar = word && pack ? remainingHints(pack, content, word) : content.grammar
  const meaning = input.meaning.trim()
  if (!targetText || !meaning) throw new Error('Target text and meaning are required')
  const context = input.context.trim()
  const source = input.source.trim()
  const edited = { ...structuredClone(original) as Note, targetText, meaning }
  edited.deckId = input.deckId ?? original.deckId
  if (input.tagText !== undefined && input.tagText !== original.tags.join('\n')) {
    edited.tags = parseNoteTags(input.tagText)
  }
  if (grammar) edited.grammar = grammar
  else delete edited.grammar
  if (context) edited.context = context
  else delete edited.context
  if (source) edited.source = source
  else delete edited.source
  return { edited, content }
}

/**
 * Bring a chosen word up to date with a dictionary refresh that finished during editing.
 * The selected ID is kept even when the newer matches no longer include it.
 */
export async function newestCheck(noteId: string, check: ImportCheck, content: Pick<Note, 'targetText' | 'grammar'>, pack: LanguagePack, services: NoteEditServices): Promise<ImportCheck> {
  let newest = check
  const saved = (await services.linking?.store.checks())?.get(noteId)
  const stored = saved && rerankCheck(pack, content, saved)
  if (stored?.candidates && stored.version > newest.version &&
    JSON.stringify(stored.cleanedText) === JSON.stringify(check.cleanedText)) {
    newest = { ...check, version: stored.version, candidates: stored.candidates, candidateIds: stored.candidateIds }
  }
  const { lexicon } = services
  if (lexicon && (lexicon.currentManifest(pack.code)?.version ?? '') > newest.version) {
    // A stalled connection must not hold up saving.
    let timer: number | undefined
    const timeout = new Promise<undefined>(resolve => { timer = window.setTimeout(resolve, 2000) })
    const result = await Promise.race([lexicon.candidates(pack.code, check.cleanedText), timeout])
      .finally(() => clearTimeout(timer))
    if (result?.kind === 'ok' && result.version > newest.version) {
      newest = { ...check, version: result.version, candidates: result.value, candidateIds: result.value.map(item => item.id) }
    }
  }
  return newest
}

/** Save supported fields against the baseline and return the new baseline. */
export async function saveNote(original: NoteSnapshot, input: NoteEditInput, services: NoteEditServices, language = '', choices?: NoteCardChoice[], decision?: { check?: ImportCheck, expectedId?: string, id: string }): Promise<NoteSnapshot> {
  const pack = languagePack(language)
  const word = decision?.check?.candidates.find(item => item.id === decision.check?.selectedId)
  const { edited, content } = applyNoteInput(original, input, language, word)
  const { targetText, meaning, grammar, context, source } = edited
  const expected = structuredClone(original) as Note

  const unchanged = edited.deckId === original.deckId && edited.tags.length === original.tags.length &&
      edited.tags.every((tag, index) => tag === original.tags[index]) &&
      sameGrammar(grammar, original.grammar) && targetText === original.targetText && meaning === original.meaning &&
      (context ? context === original.context : !Object.prototype.hasOwnProperty.call(original, 'context')) &&
      (source ? source === original.source : !Object.prototype.hasOwnProperty.call(original, 'source'))
  if (unchanged && !choices && !decision) return original

  if (decision && services.linking) {
    const { id, expectedId, check } = decision
    const timestamp = services.clock.now()
    const base = { id, timestamp, reportedAt: timestamp, schemaVersion: 2, parentIds: [], noteId: expected.id } as const
    const cleanedText = pack?.clean(content.targetText, content.grammar)
    if (check && (cleanedText?.kind !== 'word' || JSON.stringify(cleanedText) !== JSON.stringify(check.cleanedText))) throw new StaleNoteError()
    const written = await services.linking.store.writeLink({
      event: !check || check.cleared ? { ...base, type: 'noteUnlinked' }
        : { ...base, type: 'noteLinked', lexemeId: check.selectedId!, side: 'target', via: 'person' },
      expectedId, targetText: expected.targetText, grammar: expected.grammar, version: check?.version,
      check: check && { cleanedText: check.cleanedText, version: check.version, candidates: check.candidates, candidateIds: check.candidateIds },
      expectedNote: unchanged ? expected : undefined,
      edit: unchanged ? undefined : { expected, note: edited, id: services.ids.generate(), lookupGrammar: content.grammar },
    })
    if (!written) throw new StaleNoteError()
  } else if (choices) {
    for (const choice of choices) if (choice.enabled && !choice.cards.length) {
      choice.newCardId = services.ids.generate()
      choice.eventId = services.ids.generate()
    }
    await services.storage.appendNoteCardEdit(expected, edited, services.ids.generate(), services.clock.now(), choices)
  } else await services.storage.appendNoteEdit(expected, edited, services.ids.generate(), services.clock.now())
  return snapshot(edited)
}

/** Delete the note only if its complete baseline still matches. */
export async function deleteNote(original: NoteSnapshot, services: NoteEditServices): Promise<void> {
  await services.storage.appendNoteDeletion(structuredClone(original) as Note, services.ids.generate(), services.clock.now())
}

export { default as DeleteNoteDialog } from './DeleteNoteDialog.vue'
