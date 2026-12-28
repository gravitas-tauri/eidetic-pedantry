import { sameGrammar, targetContent, type NoteGrammar } from '../../core/grammar'
import type { ImportCheck } from '../capture'
import type { Linking } from '../lexicon'
import { parseNoteTags } from '../../core/model/noteTags'
import type { Note } from '../../core/model'
import type { Clock } from '../../core/ports/Clock'
import type { IdGenerator } from '../../core/ports/IdGenerator'
import type { NoteCardChoice, Storage } from '../../core/storage'

export { default as NoteDetails } from './NoteDetails.vue'
export { default as GrammarFields } from './GrammarFields.vue'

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
  const { notes, decks, cards, links } = await services.storage.readLibrary()
  const note = notes.find(item => item.id === noteId)
  if (!note) return null
  const deck = decks.find(item => item.id === note.deckId)
  return {
    note: snapshot(note),
    decision: links.get(noteId),
    deck,
    cardCount: cards.filter(card => card.noteId === noteId).length,
  }
}

/** Save supported fields against the baseline and return the new baseline. */
export async function saveNote(original: NoteSnapshot, input: NoteEditInput, services: NoteEditServices, language = '', choices?: NoteCardChoice[]): Promise<NoteSnapshot> {
  const hints = { ...('grammar' in input ? input.grammar : original.grammar) }
  if (input.targetText.trim() !== original.targetText) delete hints.literal
  const { targetText, grammar } = targetContent(language, input.targetText, Object.keys(hints).length ? hints : undefined)
  const meaning = input.meaning.trim()
  if (!targetText || !meaning) throw new Error('Target text and meaning are required')
  const context = input.context.trim()
  const source = input.source.trim()
  const expected = structuredClone(original) as Note
  const edited = { ...expected, targetText, meaning }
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

  if (edited.deckId === original.deckId && edited.tags.length === original.tags.length &&
      edited.tags.every((tag, index) => tag === original.tags[index]) &&
      sameGrammar(grammar, original.grammar) && targetText === original.targetText && meaning === original.meaning &&
      (context ? context === original.context : !Object.prototype.hasOwnProperty.call(original, 'context')) &&
      (source ? source === original.source : !Object.prototype.hasOwnProperty.call(original, 'source')) && !choices) return original

  if (choices) {
    for (const choice of choices) if (choice.enabled && !choice.cards.length) {
      choice.newCardId = services.ids.generate()
      choice.eventId = services.ids.generate()
    }
    await services.storage.appendNoteCardEdit(expected, edited, services.ids.generate(), services.clock.now(), choices)
  } else await services.storage.appendNoteEdit(expected, edited, services.ids.generate(), services.clock.now())
  return snapshot(edited)
}

export async function saveDraftLink(note: NoteSnapshot, selection: ImportCheck, expectedId: string | undefined, service: Linking) {
  const { selectedId, version, cleanedText, candidates, candidateIds } = selection
  if (!selectedId || !await service.store.saveCheck(note.id, { version, cleanedText, candidates, candidateIds })) {
    throw new Error('The selected word is stale')
  }
  const timestamp = service.clock.now()
  const id = service.ids.generate()
  const written = await service.store.writeLink({
    event: { id, timestamp, reportedAt: timestamp, schemaVersion: 2, parentIds: expectedId ? [expectedId] : [],
      type: 'noteLinked', noteId: note.id, lexemeId: selectedId, side: 'target', via: 'person' },
    expectedId, targetText: note.targetText, grammar: note.grammar, version,
  })
  if (!written) throw new Error('The note or link changed')
  return id
}

/** Delete the note only if its complete baseline still matches. */
export async function deleteNote(original: NoteSnapshot, services: NoteEditServices): Promise<void> {
  await services.storage.appendNoteDeletion(structuredClone(original) as Note, services.ids.generate(), services.clock.now())
}

export { default as DeleteNoteDialog } from './DeleteNoteDialog.vue'
