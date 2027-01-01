import { describe, expect, it } from 'vitest'
import { mergeEvents, reduceEvents, type Event } from '../src/core/events'
import { makeNote } from './fixtures'
import { at, deck, noteWithCard, review, scheduler } from './restore-fixtures'
import { createMemoryStorage } from '../src/infra/storage/memory'

/** What one device records about a note that another device deleted. */
const v2 = (minute: number) => ({ schemaVersion: 2 as const, timestamp: at(minute), reportedAt: at(minute), parentIds: [] as string[] })
const base = [deck('deck', 0), ...noteWithCard('n', 1)]
const original = { id: 'n', targetText: 'front n', meaning: 'back n' }
const gone = (id: string, minute: number, parentIds = ['n-a']): Event => ({ ...v2(minute), id, parentIds, type: 'noteDeleted', noteId: 'n' })
const edit = (id: string, minute: number, meaning: string, parentIds = ['n-a']): Event =>
  ({ ...v2(minute), id, parentIds, type: 'noteEdited', note: makeNote({ ...original, meaning }) })
const link = (id: string, minute: number): Event => ({ ...v2(minute), id, type: 'noteLinked', noteId: 'n', lexemeId: 'fr:front:noun:m', side: 'target', via: 'person' })
const card = (id: string, minute: number): Event => ({ ...v2(minute), id, type: 'cardAdded', card: { id: `${id}-card`, schemaVersion: 2, noteId: 'n', type: 'production' } })
const replay = (...logs: Event[][]) => {
  const state = reduceEvents(logs.reduce((all, log) => mergeEvents(all, log)), scheduler, { rejectReusedCardIds: true })
  expect(reduceEvents([...logs].reverse().flat(), scheduler, { rejectReusedCardIds: true })).toEqual(state)
  return state
}

describe('deletions from another device', () => {
  it('keeps a note deleted when both devices delete it (example 54)', () => {
    expect(replay([...base, gone('a', 5)], [...base, gone('b', 6)])).toMatchObject({ notes: [], cards: [] })
  })

  it.each([[4], [8]])('keeps later use in history without bringing the note back (example 55, minute %i)', minute => {
    const use = [review('r', 'n', minute), card('extra', minute), link('link', minute)]
    const state = replay([...base, gone('gone', 6)], [...base, ...use])
    expect([state.notes, state.cards, state.links.size]).toEqual([[], [], 0])
    expect(state.reviews.map(item => item.id)).toEqual(['r-r'])
  })

  it.each([[4], [8]])('restores everything as if the note had never been deleted (example 51, minute %i)', minute => {
    const use = [review('r', 'n', minute), card('extra', minute), link('link', minute), edit('edit', minute, 'hi')]
    const kept = edit('kept', 10, 'hi', ['gone', 'edit'])
    const state = replay([...base, review('before', 'n', 3), gone('gone', 6)], [...base, ...use], [...base, gone('gone', 6), edit('edit', minute, 'hi'), kept])
    const untouched = reduceEvents([...base, review('before', 'n', 3), ...use], scheduler)
    expect(untouched.cards).toHaveLength(2)
    expect(untouched.reviews).toHaveLength(2)
    expect(state).toEqual(untouched)
  })

  it('restores the note only once every deletion is settled', () => {
    const kept = edit('kept', 8, 'hi', ['a'])
    const log = [...base, gone('a', 5), gone('b', 6), kept]
    expect(reduceEvents(log, scheduler).notes).toEqual([])
    expect(reduceEvents([...log, edit('both', 9, 'hi', ['b', 'kept'])], scheduler).notes).toMatchObject([{ meaning: 'hi' }])
  })

  it('lets a second decision overturn a kept deletion', () => {
    const log = [...base, gone('a', 5), edit('edit', 6, 'hi'), gone('kept', 7, ['a', 'edit'])]
    expect(reduceEvents(log, scheduler).notes).toEqual([])
    expect(reduceEvents([...log, edit('again', 9, 'hey', ['kept'])], scheduler).notes).toMatchObject([{ meaning: 'hey' }])
  })

  it('still rejects an unknown note or card', () => {
    expect(() => reduceEvents([gone('gone', 5)], scheduler)).toThrow('Invalid event ancestry')
    expect(() => reduceEvents([...base, gone('gone', 5), review('r', 'other', 6)], scheduler)).toThrow('Invalid card review')
  })

  it('frees the deck of a deleted note, even for later use elsewhere', () => {
    const travel: Event = { id: 'travel', schemaVersion: 1, timestamp: at(0), type: 'deckChanged', deck: { id: 'travel', schemaVersion: 2, name: 'Travel', targetLanguageCode: 'fr', baseLanguageCode: 'en' } }
    const closed: Event = { ...v2(7), id: 'closed', parentIds: ['travel'], type: 'deckDeleted', deckId: 'travel' }
    const moved = [...base, travel, { ...v2(2), id: 'moved', parentIds: ['n-a'], type: 'noteEdited' as const, note: makeNote({ ...original, deckId: 'travel' }) }]
    const form: Event = { ...v2(9), id: 'form', type: 'cardAdded', card: { id: 'form-card', schemaVersion: 2, noteId: 'n', type: 'plural', form: { lexemeId: 'fr:front:noun:m', features: 'pl', prompt: 'front', answers: ['fronts'] } } }
    const state = replay([...moved, gone('gone', 6, ['moved']), closed], [...moved, link('link', 8), form])
    expect(state).toMatchObject({ notes: [], cards: [], decks: [{ id: 'default' }] })
  })
})

describe('changes made on the device that holds the deletion', () => {
  const changes: [string, Event][] = [
    ['a review', review('r', 'n', 8)],
    ['a card', card('extra', 8)],
    ['a link', link('link', 8)],
    ['an edit', edit('edit', 8, 'hi')],
    ['a second deletion', gone('again', 8)],
  ]
  it.each(changes)('rejects %s from an out-of-date screen and writes nothing', async (_, event) => {
    const storage = createMemoryStorage(scheduler)
    const log = [...base, gone('gone', 5)]
    await storage.appendEvents(log)
    await expect(storage.appendEvent(event)).rejects.toMatchObject({ name: 'ReplayError', eventId: event.id })
    expect(await storage.readEvents()).toEqual(log)
  })

  it('accepts a review of a restored note while the clock is still behind the decision', async () => {
    const storage = createMemoryStorage(scheduler)
    await storage.appendEvents([...base, gone('gone', 5), edit('edit', 6, 'hi'), edit('kept', 20, 'hi', ['gone', 'edit'])])
    await storage.appendEvent(review('r', 'n', 10))
    expect((await storage.readLibrary()).reviews).toHaveLength(1)
  })
})
