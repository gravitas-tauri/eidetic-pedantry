import { initialDeck } from './deck-fixture'
import { describe, expect, it } from 'vitest'
import { mergeEvents, reduceEvents } from '../src/core/events'
import type { Event } from '../src/core/events'
import type { CardRecord, Note, Review } from '../src/core/model'
import { createFsrsScheduler } from '../src/infra/scheduler/fsrs'

const scheduler = createFsrsScheduler()
const time = (day: number) => `2026-01-${String(day).padStart(2, '0')}T12:00:00.000Z`
const note: Note = { id: 'n', schemaVersion: 2, targetText: 'bonjour', meaning: 'hello', deckId: 'default', tags: [] }
const card: CardRecord = { id: 'c', schemaVersion: 2, noteId: 'n', type: 'recognition' }
const event = (id: string, day: number) => ({ id, timestamp: time(day), schemaVersion: 1 as const })
const added: Event[] = [
  { ...event('1', 1), type: 'noteAdded', note },
  { ...event('2', 1), type: 'cardAdded', card },
]
function review(id: string, day: number): Event {
  const record: Review = { id, schemaVersion: 1, cardId: 'c', timestamp: time(day), grade: 'good' }
  return { ...event(id, day), type: 'cardReviewed', review: record }
}

describe('event log merge', () => {
  it('unions logs deterministically, deduplicating within and across inputs', () => {
    const edit: Event = { ...event('3', 2), type: 'noteEdited', note: { ...note, targetText: 'salut' } }
    const a = [edit, added[0]!, structuredClone(added[0]!)]
    const b = [added[1]!, structuredClone(edit)]
    const original = structuredClone([a, b])
    const merged = mergeEvents(a, b)
    expect(merged).toEqual([added[0], added[1], edit])
    expect(mergeEvents(b, a)).toEqual(merged)
    expect(mergeEvents(merged, merged)).toEqual(merged)
    expect(mergeEvents([], [])).toEqual([])
    expect(reduceEvents([initialDeck, ...merged], scheduler).notes[0]?.targetText).toBe('salut')
    if (merged[0]?.type === 'noteAdded') merged[0].note.tags.push('changed')
    expect([a, b]).toEqual(original)
  })

  it('rejects conflicting IDs regardless of input order, including within a log', () => {
    const conflict = { ...added[0]!, timestamp: time(2) }
    expect(() => mergeEvents([added[0]!], [conflict])).toThrow('Conflicting event ID')
    expect(() => mergeEvents([conflict], [added[0]!])).toThrow('Conflicting event ID')
    expect(() => mergeEvents([conflict, added[0]!], [])).toThrow('Conflicting event ID')
  })

  it('rejects invalid metadata and accepts duplicates with different object key order', () => {
    const duplicate: Event = { note, type: 'noteAdded', timestamp: time(1), schemaVersion: 1, id: '1' }
    expect(mergeEvents([added[0]!], [duplicate])).toEqual([added[0]])
    expect(() => mergeEvents([{ ...added[0]!, timestamp: 'bad' }], [])).toThrow('Invalid event metadata')
  })
})

describe('event reducer', () => {
  it('orders and deduplicates events deterministically without mutating its input', () => {
    const edited = { ...note, targetText: 'salut', tags: ['greeting'] }
    const edit: Event = { ...event('3', 2), type: 'noteEdited', note: edited }
    const deck: Event = { ...event('4', 2), type: 'deckChanged', deck: { id: 'default', schemaVersion: 2, name: 'French', baseLanguageCode: 'en', targetLanguageCode: 'fr' } }
    const log = [initialDeck, deck, edit, added[1]!, added[0]!, structuredClone(edit)]
    const original = structuredClone(log)
    const result = reduceEvents(log, scheduler)
    expect(result.notes).toEqual([edited])
    expect(result.decks[0]?.name).toBe('French')
    expect(result.cards).toEqual([{ ...card, schedulingState: scheduler.initialState(time(1)) }])
    expect(reduceEvents([...log].reverse(), scheduler)).toEqual(result)
    expect(log).toEqual(original)
    result.notes[0]!.tags.push('changed')
    expect(log).toEqual(original)
  })

  it('replays later reviews after undoing an earlier review', () => {
    const first = review('r1', 2)
    const second = review('r2', 3)
    const undo: Event = { ...event('undo', 4), type: 'reviewUndone', reviewEventId: 'r1' }
    const result = reduceEvents([undo, second, initialDeck, ...added, first, undo], scheduler)
    expect(result.cards[0]?.schedulingState).toEqual(scheduler.review(scheduler.initialState(time(1)), 'good', time(3)))
    expect(result.reviews.map(item => item.id)).toEqual(['r2'])
    expect(reduceEvents(mergeEvents([initialDeck, ...added, second], [initialDeck, ...added, first]), scheduler).cards[0]?.schedulingState)
      .toEqual(scheduler.review(scheduler.review(scheduler.initialState(time(1)), 'good', time(2)), 'good', time(3)))
  })

  it('deletes a note and its cards while preserving review history', () => {
    const deleted: Event = { ...event('delete', 3), type: 'noteDeleted', noteId: 'n' }
    const result = reduceEvents([initialDeck, ...added, review('r1', 2), deleted], scheduler)
    expect(result.notes).toEqual([])
    expect(result.cards).toEqual([])
    expect(result.reviews).toHaveLength(1)
  })

  it('rejects conflicting IDs, missing references and invalid metadata', () => {
    expect(() => reduceEvents([initialDeck, ...added, { ...added[0]!, timestamp: time(2) }], scheduler)).toThrow('Conflicting event ID')
    expect(() => reduceEvents([{ ...event('undo', 1), type: 'reviewUndone', reviewEventId: 'missing' }], scheduler)).toThrow('unknown review')
    expect(() => reduceEvents([added[1]!], scheduler)).toThrow('Invalid card addition')
    expect(() => reduceEvents([initialDeck, ...added, { ...event('bad', 2), type: 'noteDeleted', noteId: 'missing' }], scheduler)).toThrow('Note does not exist')
    expect(() => reduceEvents([{ ...added[0]!, timestamp: 'bad' }], scheduler)).toThrow('Invalid event metadata')
  })
})
describe('deck ownership', () => {
  const change = (targetLanguageCode: string, baseLanguageCode: string, day = 3): Event => ({
    ...event('pair', day), type: 'deckChanged',
    deck: { id: 'default', schemaVersion: 2, name: 'Words', targetLanguageCode, baseLanguageCode },
  })

  it('accepts distinct supported languages and rejects all other pairs', () => {
    const codes = ['fr', 'de', 'es', 'it', 'en']
    for (const target of [...codes, '', 'xx']) {
      for (const base of [...codes, '', 'xx']) {
        const replay = () => reduceEvents([change(target, base)], scheduler)
        if (target !== base && codes.includes(target) && codes.includes(base)) expect(replay().decks).toHaveLength(1)
        else expect(replay).toThrow('Invalid deck languages')
      }
    }
  })

  it('locks each role after first use, including after deletion', () => {
    const deleted: Event = { ...event('delete', 2), type: 'noteDeleted', noteId: note.id }
    for (const pair of [change('de', 'en'), change('fr', 'de')]) {
      expect(reduceEvents([initialDeck, pair], scheduler).decks).toHaveLength(1)
      for (const suffix of [[], [deleted]]) {
        expect(() => reduceEvents([initialDeck, ...added, ...suffix, pair], scheduler)).toThrow('Deck languages are fixed')
      }
    }
  })

  it('rejects missing decks and attempts to transfer an existing note', () => {
    expect(() => reduceEvents(added, scheduler)).toThrow('Invalid note deck')
    const other: Event = { ...event('other', 1), type: 'deckChanged', deck: {
      id: 'other', schemaVersion: 2, name: 'Other', targetLanguageCode: 'de', baseLanguageCode: 'fr',
    } }
    const edit: Event = { ...event('move', 2), type: 'noteEdited', note: { ...note, deckId: 'other' } }
    expect(() => reduceEvents([initialDeck, ...added, other, edit], scheduler)).toThrow('Invalid note deck')
  })
})
