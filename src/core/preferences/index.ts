import { languages, type Card, type Deck, type Note } from '../model'

export const defaultSession = { size: 10, minimumNew: 5 }
export const playableTypes = ['recognition', 'production'] as const
export type Preferences = {
  activeLanguages: string[]
  enabledCardTypes: string[]
  strictness: 'forgiving' | 'strict'
  theme: 'light' | 'dark'
}

export function defaultPreferences(): Preferences {
  return {
    activeLanguages: languages.map(language => language.code),
    enabledCardTypes: [...playableTypes],
    strictness: 'forgiving',
    theme: 'light',
  }
}

function selection(value: unknown, choices: readonly string[]) {
  return Array.isArray(value) && value.length > 0 && value.length <= choices.length
    && new Set(value).size === value.length && value.every(item => choices.includes(item))
}

export function validPreferences(value: unknown): value is Preferences {
  if (!value || typeof value !== 'object' || Object.keys(value).length !== 4) return false
  const p = value as Partial<Preferences>
  return selection(p.activeLanguages, defaultPreferences().activeLanguages)
    && selection(p.enabledCardTypes, playableTypes)
    && (p.strictness === 'forgiving' || p.strictness === 'strict')
    && (p.theme === 'light' || p.theme === 'dark')
}

export function studyCards(cards: readonly Card[], notes: readonly Note[], decks: readonly Deck[], value: unknown) {
  const preferences = validPreferences(value) ? value : defaultPreferences()
  const activeDecks = new Set(decks.filter(deck => preferences.activeLanguages.includes(deck.targetLanguageCode)).map(deck => deck.id))
  const activeNotes = new Set(notes.filter(note => activeDecks.has(note.deckId)).map(note => note.id))
  return cards.filter(card => activeNotes.has(card.noteId) && preferences.enabledCardTypes.includes(card.type))
}
