import type { Note } from '../../core/model'
import type { Clock } from '../../core/ports/Clock'
import type { IdGenerator } from '../../core/ports/IdGenerator'
import type { Storage } from '../../core/storage'

export interface NoteEditServices {
  storage: Storage
  clock: Clock
  ids: IdGenerator
}

export interface NoteEditInput {
  front: string
  back: string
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
export async function loadNote(noteId: string, services: NoteEditServices): Promise<NoteSnapshot | null> {
  const note = (await services.storage.readNotes()).find(item => item.id === noteId)
  return note ? snapshot(note) : null
}

/** Save supported fields against the baseline and return the new baseline. */
export async function saveNote(original: NoteSnapshot, input: NoteEditInput, services: NoteEditServices): Promise<NoteSnapshot> {
  const front = input.front.trim()
  const back = input.back.trim()
  if (!front || !back) throw new Error('Front and back are required')
  const context = input.context.trim()
  const source = input.source.trim()
  const expected = structuredClone(original) as Note
  const edited = { ...expected, front, back }
  if (context) edited.context = context
  else delete edited.context
  if (source) edited.source = source
  else delete edited.source

  if (front === original.front && back === original.back &&
      (context ? context === original.context : !Object.prototype.hasOwnProperty.call(original, 'context')) &&
      (source ? source === original.source : !Object.prototype.hasOwnProperty.call(original, 'source'))) return original

  await services.storage.appendNoteEdit(expected, edited, services.ids.generate(), services.clock.now())
  return snapshot(edited)
}

/** Delete the note only if its complete baseline still matches. */
export async function deleteNote(original: NoteSnapshot, services: NoteEditServices): Promise<void> {
  await services.storage.appendNoteDeletion(structuredClone(original) as Note, services.ids.generate(), services.clock.now())
}
/** Count the cards made from a note, for the delete confirmation. */
export async function countCards(noteId: string, services: Pick<NoteEditServices, 'storage'>): Promise<number> {
  return (await services.storage.readCards()).filter(card => card.noteId === noteId).length
}

export { default as DeleteNoteDialog } from './DeleteNoteDialog.vue'
