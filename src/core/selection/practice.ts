import { languagePack, type LanguagePack } from '../grammar'
import type { LinkEvent } from '../events'
import type { Lexeme, PartOfSpeech } from '../lexicon'
import type { Card, Deck, Note } from '../model'
import { grammarDecision } from '../lexicon/decision'
import type { LexiconCheck, SavedLexeme } from '../ports/LexiconStore'

export const objectives = {
  recognition: 'Recognition', production: 'Production', gender: 'Gender', plural: 'Plural',
  declension: 'Declension', conjugation: 'Conjugation', agreement: 'Agreement',
}
export type Objective = keyof typeof objectives
export const classes = {
  noun: ['gender', 'plural', 'declension'], verb: ['conjugation'], adj: ['agreement'],
} as const

export interface Practice {
  review?: boolean
  wordTypes?: PartOfSpeech[]
  decks: string[]
  tags: string[]
  objectives: Objective[]
  cases: string[]
  tenses: string[]
  adjectiveCases: string[]
  strengths: string[]
}

export function defaultPractice(): Practice {
  return { decks: [], tags: [], objectives: ['recognition', 'production'], cases: [], tenses: [], adjectiveCases: [], strengths: [] }
}

export function deckReview(decks: string[]): Practice {
  return { ...defaultPractice(), decks, review: true }
}

export function objective(card: Pick<Card, 'type' | 'form'>): Objective | undefined {
  switch (card.type) {
    case 'article': return card.form?.features === 'def.nom.sg' || card.form?.features === 'def.sg' ? 'gender' : undefined
    case 'listening': case 'gender': case 'cloze': return
    default: return card.type
  }
}

function matches(values: string[], key?: string) {
  return !values.length || (!!key && values.includes(key))
}

export function requested(card: Pick<Card, 'type' | 'form'>, practice: Practice, pack?: LanguagePack) {
  const kind = objective(card)
  if (!kind || !practice.objectives.includes(kind)) return false
  if (!card.form) return true
  const parts = card.form.features.split('.')
  switch (kind) {
    case 'conjugation': return matches(practice.tenses, parts[parts.indexOf('ind') + 1])
    case 'declension': return parts[0] !== 'nom' && matches(practice.cases, parts[0])
    case 'agreement':
      return (!pack?.practice.strengths || matches(practice.strengths, parts[0]))
        && (!pack?.practice.cases || matches(practice.adjectiveCases, parts[1]))
    default: return true
  }
}

interface Library {
  decks: readonly Deck[]
  notes: readonly Note[]
  cards: readonly Card[]
  links: ReadonlyMap<string, LinkEvent>
}

export function selectPractice(library: Library, practice: Practice, copies: readonly SavedLexeme[], checks?: ReadonlyMap<string, LexiconCheck>, includeAll = false) {
  if (practice.review) practice = deckReview(practice.decks)
  const saved = new Map(copies.map(copy => [copy.lexeme.id, copy]))
  const material = library.notes.filter(note => matches(practice.decks, note.deckId) &&
    practice.tags.every(tag => note.tags.includes(tag)))
  const packs = new Map(library.decks.map(deck => [deck.id, languagePack(deck.targetLanguageCode)]))
  const decisions = new Map<string, ReturnType<typeof grammarDecision>>()
  const words = new Map<string, Lexeme>()
  const parts = new Map<string, PartOfSpeech>()
  for (const note of material) {
    const link = library.links.get(note.id)
    const copy = link?.type === 'noteLinked' ? saved.get(link.lexemeId) : undefined
    const pack = packs.get(note.deckId)
    if (pack) decisions.set(note.id, grammarDecision(pack, note, link, copy, checks?.get(note.id)))
    const word = copy?.lexeme
    if (word) {
      words.set(note.id, word)
      parts.set(note.id, word.pos)
    }
  }
  // Restored cards may retain a valid link without the dictionary copy.
  for (const card of library.cards) {
    const link = library.links.get(card.noteId)
    if (!card.form || link?.type !== 'noteLinked' || card.form.lexemeId !== link.lexemeId || parts.has(card.noteId)) continue
    parts.set(card.noteId, card.type === 'conjugation' ? 'verb' : card.type === 'agreement' ? 'adj' : 'noun')
  }
  const selected = practice.wordTypes?.length ? practice.wordTypes : (Object.keys(classes) as PartOfSpeech[]).filter(pos =>
    classes[pos].some(kind => practice.objectives.includes(kind)))
  const notes = material.filter(note => {
    const pos = parts.get(note.id)
    return (includeAll && !practice.wordTypes?.length) || !selected.length || (pos && selected.includes(pos))
  })
  const notePacks = new Map(notes.map(note => [note.id, packs.get(note.deckId)]))
  const cards = library.cards.filter(card => {
    if (!notePacks.has(card.noteId)) return false
    if (!includeAll && !requested(card, practice, notePacks.get(card.noteId))) return false
    if (!card.form) return card.type === 'recognition' || card.type === 'production'
    const link = library.links.get(card.noteId)
    return link?.type === 'noteLinked' && link.lexemeId === card.form.lexemeId
  })
  return { material, notes, cards, words, parts, selected, decisions }
}
