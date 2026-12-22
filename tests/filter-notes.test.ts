import { expect, it } from 'vitest'
import { filterNotes } from '../src/modules/note-list/filterNotes'
import { makeDeck, makeNote } from './fixtures'

const deck = makeDeck()
const decks = new Map([[deck.id, deck]])
const notes = [makeNote({ context: 'Au café', source: 'Lesson 1', tags: ['day one'] }), makeNote({ id: 'm', targetText: 'merci', meaning: 'thanks' })]
const filters = { text: '', deckId: '', tag: '', language: '' }

it.each([' BON ', 'hello', 'CAFE\u0301', 'sson 1'])('matches note content for %s', text => {
  expect(filterNotes(notes, decks, { ...filters, text })).toEqual([notes[0]])
})

it('preserves order and distinguishes accents, whole tags and target from base language', () => {
  expect(filterNotes(notes, decks, { ...filters, text: '  ', language: 'fr' })).toEqual(notes)
  for (const criterion of [{ text: 'cafe' }, { tag: 'day' }, { language: 'en' }]) {
    expect(filterNotes(notes, decks, { ...filters, ...criterion })).toEqual([])
  }
})
