import { describe, expect, expectTypeOf, it } from 'vitest'
import { DEFAULT_DECK_ID } from '../src/core/model'
import type { Card, Deck, Grade, Language, Note, Review, SchedulingState } from '../src/core/model'

describe('domain model', () => {
  it('represents a single-language default deck and independently scheduled sibling cards', () => {
    const language: Language = { code: 'fr', name: 'French' }
    const deck: Deck = { id: DEFAULT_DECK_ID, schemaVersion: 1, name: 'Default', languageCode: language.code }
    const note: Note = { id: 'note-1', schemaVersion: 1, front: 'bonjour', back: 'hello', languageCode: language.code, tags: [] }
    const state: SchedulingState = { scheduler: 'example', data: { due: '2026-01-01T00:00:00Z' } }
    const card: Card = { id: 'card-1', schemaVersion: 1, noteId: note.id, deckId: deck.id, type: 'recognition', schedulingState: state }
    const sibling: Card = { ...card, id: 'card-2', type: 'production' }
    const review: Review = { id: 'review-1', schemaVersion: 1, cardId: card.id, timestamp: '2026-01-01T00:00:00Z', grade: 'good', stateBefore: state, stateAfter: state }

    expect(sibling.noteId).toBe(card.noteId)
    expect(sibling.id).not.toBe(card.id)
    expect(JSON.parse(JSON.stringify({ deck, note, card, sibling, review }))).toEqual({ deck, note, card, sibling, review })
  })

  it('defines the grade and review state types', () => {
    expectTypeOf<Grade>().toEqualTypeOf<'again' | 'hard' | 'good' | 'easy'>()
    expectTypeOf<Review['stateBefore']>().toEqualTypeOf<SchedulingState>()
    expectTypeOf<Review>().toHaveProperty('schemaVersion')
  })
})