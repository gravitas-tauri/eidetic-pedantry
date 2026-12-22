import type { Deck, Note } from '../../core/model'

export interface NoteFilters {
  text: string
  deckId: string
  tag: string
  language: string
}

function normalize(text: string) {
  return text.normalize().toLowerCase()
}

export function filterNotes(notes: readonly Note[], decks: ReadonlyMap<string, Deck>, filters: NoteFilters) {
  const query = normalize(filters.text.trim())
  return notes.filter(note => {
    if (filters.deckId && note.deckId !== filters.deckId) return false
    if (filters.tag && !note.tags.includes(filters.tag)) return false
    if (filters.language && decks.get(note.deckId)?.targetLanguageCode !== filters.language) return false
    return !query || [note.targetText, note.meaning, note.context, note.source]
      .some(field => field && normalize(field).includes(query))
  })
}
