import { sameGrammar, targetContent, type NoteGrammar } from '../../core/grammar'
import type { Linking } from '../lexicon'
import { parseNoteTags } from '../../core/model/noteTags'
import { samePair, type Note } from '../../core/model'
import type { Clock } from '../../core/ports/Clock'
import type { IdGenerator } from '../../core/ports/IdGenerator'
import type { NoteCardChoice, Storage } from '../../core/storage'

export interface NoteEditServices {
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
  const { notes, decks, cards } = await services.storage.readLibrary()
  const settings = await services.storage.readSettings()
  const note = notes.find(item => item.id === noteId)
  if (!note) return null
  const deck = decks.find(item => item.id === note.deckId)
  return {
    note: snapshot(note),
    deck,
    destinations: deck ? decks.filter(item => samePair(item, deck)) : [],
    cardCount: cards.filter(card => card.noteId === noteId).length,
    choices: (['recognition', 'production'] as const).map(type => {
      const matches = cards.filter(card => card.noteId === noteId && card.type === type)
      return { type, cards: matches.map(card => ({ id: card.id, visibility: settings[`cardVisibility:${card.id}`] })), enabled: matches.some(card => settings[`cardVisibility:${card.id}`] !== 'suspended') }
    }),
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

/** Delete the note only if its complete baseline still matches. */
export async function deleteNote(original: NoteSnapshot, services: NoteEditServices): Promise<void> {
  await services.storage.appendNoteDeletion(structuredClone(original) as Note, services.ids.generate(), services.clock.now())
}

export { default as DeleteNoteDialog } from './DeleteNoteDialog.vue'
