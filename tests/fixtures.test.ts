import { expect, it } from 'vitest'
import { makeCaptureInput, makeDeckEvent, makeLexeme, makeNote, makeNoteEvents } from './fixtures'
import { reduceEvents } from '../src/core/events'
import { createFsrsScheduler } from '../src/infra/scheduler/fsrs'

it('creates independent fixtures without sharing mutable defaults or caller tags', () => {
  const tags = ['food']
  makeNote({ tags }).tags.push('drink')
  makeCaptureInput({ tags }).tags!.push('drink')
  expect(tags).toEqual(['food'])
  makeNote().tags.push('greeting')
  expect(makeNote().tags).toEqual([])
})

it('links a custom card to its note and produces a replayable event sequence', () => {
  const events = makeNoteEvents({ note: { id: 'word' }, card: { id: 'recall', type: 'production' } })
  const state = reduceEvents([makeDeckEvent(), ...events], createFsrsScheduler())
  expect(state.notes[0]?.deckId).toBe(state.decks[0]?.id)
  expect(state.cards[0]).toMatchObject({ id: 'recall', noteId: 'word', type: 'production' })
})

it('derives a lexeme ID from its overrides and shares no mutable defaults', () => {
  expect(makeLexeme({ lemma: 'livre', gender: 'm' }).id).toBe('fr:livre:noun:m')
  expect(makeLexeme({ lemma: 'marocain', pos: 'adj' })).toEqual({ id: 'fr:marocain:adj', lemma: 'marocain', pos: 'adj', forms: {}, tags: [] })
  const forms = { pl: ['oasis'] }
  makeLexeme({ forms }).forms.pl!.push('oasiss')
  expect(forms).toEqual({ pl: ['oasis'] })
})
