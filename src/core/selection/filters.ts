import type { LinkEvent } from '../events'
import { formKey, generateInflectedForms, languagePack, resolveGrammar, type InflectedFormSelection, type NoteGrammar } from '../grammar'
import { matchesWord } from '../lexicon'
import type { Card, Deck, Note } from '../model'
import type { SavedLexeme } from '../ports/LexiconStore'
import { playableTypes } from '../preferences'

type QuestionType = typeof playableTypes[number]
export interface StudyFilter {
  decks: string[]
  tags: string[]
  targets: string[]
  bases: string[]
  grammar: Partial<Record<keyof NoteGrammar, string>>
  types: QuestionType[]
  forms: InflectedFormSelection[]
}

export function emptyFilter(): StudyFilter {
  return { decks: [], tags: [], targets: [], bases: [], grammar: {}, types: [], forms: [] }
}

interface Library {
  notes: readonly Note[]
  decks: readonly Deck[]
  cards: readonly Card[]
  links: ReadonlyMap<string, LinkEvent>
}

function includes(values: readonly string[], value: string) {
  return !values.length || values.includes(value)
}

function matchesGrammar(note: Note, language: string, grammar: StudyFilter['grammar'], saved?: SavedLexeme) {
  const pack = languagePack(language)
  const input = pack?.clean(note.targetText, note.grammar)
  const word = saved && pack && input?.kind === 'word' && matchesWord(saved.lexeme, pack, input)
    ? saved.lexeme : undefined
  const { effective } = resolveGrammar(pack?.fields ?? [], note.grammar, word)
  return Object.entries(grammar).every(([key, value]) => !value || effective[key as keyof NoteGrammar] === value)
}

/** Return existing identities before Study eligibility, including deselected questions. */
export function selectExisting(library: Library, filter: StudyFilter, copies: readonly SavedLexeme[]) {
  const { decks, tags, targets, bases, grammar, types, forms } = filter
  const grammatical = Object.values(grammar).some(Boolean) || forms.length ||
    types.some(type => type !== 'recognition' && type !== 'production')
  if (grammatical && targets.length !== 1) throw new Error('Choose one target language for grammar')
  if (forms.some(form => !types.includes(form.kind))) throw new Error('Choose the corresponding card type')
  const languages = new Map(library.decks.filter(deck => includes(decks, deck.id) &&
    includes(targets, deck.targetLanguageCode) && includes(bases, deck.baseLanguageCode))
    .map(deck => [deck.id, deck.targetLanguageCode]))
  const saved = new Map(copies.map(copy => [copy.lexeme.id, copy]))
  const notes = library.notes.filter(note => {
    const language = languages.get(note.deckId)
    if (!language || !tags.every(tag => note.tags.includes(tag))) return false
    if (!Object.values(grammar).some(Boolean)) return true
    const link = library.links.get(note.id)
    return matchesGrammar(note, language, grammar, link?.type === 'noteLinked' ? saved.get(link.lexemeId) : undefined)
  })
  const noteIds = new Set(notes.map(note => note.id))
  const selected = new Set(forms.map(formKey))
  const restricted = new Set<string>(forms.map(form => form.kind))
  const cards = library.cards.filter(card => {
    if (!noteIds.has(card.noteId) || !includes(types, card.type)) return false
    const link = library.links.get(card.noteId)
    if (card.form && (link?.type !== 'noteLinked' || link.lexemeId !== card.form.lexemeId)) return false
    if (!card.form && card.type !== 'recognition' && card.type !== 'production') return false
    const key = card.form ? card.type + ':' + card.form.features : card.type
    return !restricted.has(card.type) || selected.has(key)
  })
  return { notes, cards }
}

/** Preview missing questions separately so starting Study never needs to generate forms. */
export function matchStudy(library: Library, filter: StudyFilter, copies: readonly SavedLexeme[]) {
  const { notes, cards } = selectExisting(library, filter, copies)
  const { forms } = filter
  const types = filter.types.length ? filter.types : playableTypes
  const languages = new Map(library.decks.map(deck => [deck.id, deck.targetLanguageCode]))
  const restricted = new Set<string>(forms.map(form => form.kind))
  const saved = new Map(copies.map(copy => [copy.lexeme.id, copy]))
  const existing = new Map<string, Set<string>>()
  for (const card of cards) {
    const keys = existing.get(card.noteId) ?? new Set<string>()
    keys.add(card.form ? card.type + ':' + card.form.features : card.type)
    existing.set(card.noteId, keys)
  }
  const missing = notes.flatMap(note => {
    const link = library.links.get(note.id)
    const keys = new Set<string>()
    for (const type of types) {
      if (type === 'recognition' || type === 'production') keys.add(type)
      else if (restricted.has(type)) {
        for (const form of forms) if (form.kind === type) keys.add(formKey(form))
      }
    }
    if (link?.type === 'noteLinked' && types.some(type => !restricted.has(type) && type !== 'recognition' && type !== 'production')) {
      const result = generateInflectedForms({ language: languages.get(note.deckId)!, lexemeId: link.lexemeId, link, saved: saved.get(link.lexemeId) })
      if (result.status === 'ready') {
        for (const form of result.results) {
          if (types.includes(form.kind) && !restricted.has(form.kind) && form.status === 'available') keys.add(formKey(form))
        }
      }
    }
    return [...keys].filter(key => !existing.get(note.id)?.has(key)).map(key => ({ noteId: note.id, key }))
  })
  return { notes, cards, missing }
}
