import { describe, expect, expectTypeOf, it } from 'vitest'
import { cardSides, DEFAULT_DECK_ID } from '../src/core/model'
import type { Card, Deck, Grade, Language, Note, Review, SchedulingState } from '../src/core/model'

describe('domain model', () => {
  it('represents a French–English default deck and independently scheduled sibling cards', () => {
    const language: Language = { code: 'fr', name: 'French' }
    const deck: Deck = { id: DEFAULT_DECK_ID, schemaVersion: 2, name: 'Default', baseLanguageCode: 'en', targetLanguageCode: language.code }
    const note: Note = { id: 'note-1', schemaVersion: 2, targetText: 'bonjour', meaning: 'hello', deckId: deck.id, tags: [] }
    const state: SchedulingState = { scheduler: 'example', data: { due: '2026-01-01T00:00:00Z' } }
    const card: Card = { id: 'card-1', schemaVersion: 2, noteId: note.id, type: 'recognition', schedulingState: state }
    const sibling: Card = { ...card, id: 'card-2', type: 'production' }
    const review: Review = { id: 'review-1', schemaVersion: 1, cardId: card.id, timestamp: '2026-01-01T00:00:00Z', grade: 'good' }

    expect(cardSides(card, note, deck)?.prompt).toEqual({ text: 'bonjour', code: 'fr' })
    expect(cardSides(sibling, note, deck)?.prompt).toEqual({ text: 'hello', code: 'en' })
    expect(cardSides(card, note)).toBeNull()
    expect(cardSides(card, note, { ...deck, id: 'foreign' })).toBeNull()
    expect(cardSides(card, note, { ...deck, baseLanguageCode: 'fr' })).toBeNull()
    expect(sibling.noteId).toBe(card.noteId)
    expect(sibling.id).not.toBe(card.id)
    expect(JSON.parse(JSON.stringify({ deck, note, card, sibling, review }))).toEqual({ deck, note, card, sibling, review })
  })

  it('defines the grade and card state types', () => {
    expectTypeOf<Grade>().toEqualTypeOf<'again' | 'hard' | 'good' | 'easy'>()
    expectTypeOf<Card['schedulingState']>().toEqualTypeOf<SchedulingState>()
    expectTypeOf<Review>().toHaveProperty('schemaVersion')
  })
})