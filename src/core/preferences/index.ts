import { formTypes } from '../grammar'
import type { LinkEvent } from '../events'
import { languages, type JsonValue, type Card, type Deck, type Note } from '../model'

export const defaultSession = { size: 10, minimumNew: 5 }
export function readSessionDefaults(value: JsonValue | undefined) {
  if (value === undefined) return defaultSession
  if (!value || typeof value !== 'object' || !('size' in value) || !('minimumNew' in value)) return
  const { size, minimumNew } = value
  if (typeof size === 'number' && Number.isSafeInteger(size) && size >= 1
    && typeof minimumNew === 'number' && Number.isSafeInteger(minimumNew) && minimumNew >= 0 && minimumNew <= size) {
    return { size, minimumNew }
  }
}

export const playableTypes = ['recognition', 'production', ...formTypes] as const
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

export function studyCards(cards: readonly Card[], notes: readonly Note[], decks: readonly Deck[], links: ReadonlyMap<string, LinkEvent>) {
  const activeDecks = new Set(decks.map(deck => deck.id))
  const activeNotes = new Set(notes.filter(note => activeDecks.has(note.deckId)).map(note => note.id))
  return cards.filter(card => {
    if (!activeNotes.has(card.noteId) || !playableTypes.some(type => type === card.type)) return false
    if (!card.form) return card.type === 'recognition' || card.type === 'production'
    const link = links.get(card.noteId)
    return link?.type === 'noteLinked' && link.lexemeId === card.form.lexemeId
  })
}
