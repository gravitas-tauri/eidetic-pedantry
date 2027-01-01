import { describe, expect, it } from 'vitest'
import { reduceEvents, type Event } from '../src/core/events'
import type { Note } from '../src/core/model'
import { combineLogs, type CombineProblem } from '../src/core/sync'
import { makeNote } from './fixtures'
import { at, deck, noteWithCard, review, scheduler } from './restore-fixtures'

const base = [deck('deck', 0), ...noteWithCard('n', 1)]
const original = { id: 'n', targetText: 'front n', meaning: 'back n' }

/** Version 1 without parents, version 2 with them. */
function edit(id: string, minute: number, changes: Partial<Note>, parentIds?: string[]): Event {
  const event = { id, timestamp: at(minute), type: 'noteEdited' as const, note: makeNote({ ...original, ...changes }) }
  return parentIds ? { ...event, schemaVersion: 2, parentIds, reportedAt: at(minute) } : { ...event, schemaVersion: 1 }
}

function remove(id: string, minute: number): Event {
  return { id, schemaVersion: 2, timestamp: at(minute), reportedAt: at(minute), parentIds: ['n-a'], type: 'noteDeleted', noteId: 'n' }
}

function permutations<T>(items: readonly T[]): T[][] {
  return items.length < 2 ? [[...items]]
    : items.flatMap((item, i) => permutations([...items.slice(0, i), ...items.slice(i + 1)]).map(rest => [item, ...rest]))
}

/** Combine in every arrival order, expecting the same history each time. */
function combined(...logs: Event[][]): readonly Event[] {
  const results = permutations(logs).map(order => {
    const result = combineLogs(order, scheduler)
    if (!result.ok) throw new Error(`Unexpected problem: ${result.problem.kind}`)
    return result.events
  })
  for (const events of results) expect(events).toEqual(results[0])
  return results[0]!
}

function problem(...logs: Event[][]): CombineProblem {
  const result = combineLogs(logs, scheduler)
  if (result.ok) throw new Error('Expected a problem')
  return result.problem
}

/** The IDs of the competing changes to note n, the same in every arrival order. */
function competing(...logs: Event[][]): string[] {
  const results = permutations(logs).map(order => {
    const found = problem(...order)
    if (found.kind !== 'divergentNotes') throw new Error(`Unexpected problem: ${found.kind}`)
    expect(found.notes.map(note => note.noteId)).toEqual(['n'])
    return found.notes[0]!.heads.map(event => event.id)
  })
  for (const ids of results) expect(ids).toEqual(results[0])
  return results[0]!
}

const ids = (events: readonly Event[]) => events.map(event => event.id)
const notes = (events: readonly Event[]) => reduceEvents(events, scheduler).notes

describe('combining histories', () => {
  it('keeps simultaneous reviews from both devices (example 5)', () => {
    const events = combined([...base, review('b', 'n', 5)], [...base, review('c', 'n', 5)])
    expect(ids(events)).toEqual(['deck', 'n-a', 'n-b', 'b', 'c'])
    expect(reduceEvents(events, scheduler).reviews.map(item => item.id)).toEqual(['b-r', 'c-r'])
  })

  it('recovers every contribution from three copies and repeats without change (example 23)', () => {
    const phone = [...base, review('d', 'n', 6)]
    const laptop = [...base, review('e', 'n', 5)]
    const tablet = [review('f', 'n', 4), ...base].reverse()
    const before = structuredClone([phone, laptop, tablet])
    const events = combined(phone, laptop, tablet)
    expect(ids(events)).toEqual(['deck', 'n-a', 'n-b', 'f', 'e', 'd'])
    expect(combined([...events], phone, phone)).toEqual(events)
    expect([phone, laptop, tablet]).toEqual(before)
  })

  it('accepts empty histories', () => {
    expect(combined()).toEqual([])
    expect(combined([], [])).toEqual([])
    expect(combined([], base)).toEqual(base)
  })

  it('identifies a history that cannot be rebuilt alone, even if another would complete it (example 7)', () => {
    expect(problem(base, [review('orphan', 'n', 5)])).toMatchObject({
      kind: 'source', source: 1, error: { reason: 'reviewMissingCard', eventId: 'orphan' },
    })
  })

  it('identifies the histories that disagree about one event (example 7)', () => {
    const changed = [base[0]!, ...noteWithCard('n', 2)]
    expect(problem(base, [], changed)).toMatchObject({ kind: 'conflict', sources: [0, 2], error: { reason: 'conflictingId', eventId: 'n-a' } })
  })

  it('identifies an invalid combination of valid histories (example 7)', () => {
    const named = (id: string, minute: number): Event => {
      const event = deck(id, minute)
      return event.type === 'deckChanged' ? { ...event, deck: { ...event.deck, id, name: 'Travel' } } : event
    }
    expect(problem(base, [named('a', 1)], [named('b', 2)])).toMatchObject({ kind: 'combined', sources: [2], error: { reason: 'duplicateDeckName', eventId: 'b' } })
  })

  it('rejects different final deck languages that would replay together, in every order', () => {
    // Both decks precede the first note, so replay alone accepts the change.
    const logs = [[deck('early', -1, 'de')], [deck('early', -1, 'de')], base]
    expect(() => reduceEvents(logs.flat(), scheduler)).not.toThrow()
    for (const order of permutations(logs)) {
      expect(problem(...order)).toMatchObject({
        kind: 'combined', sources: [order.indexOf(base)],
        error: { reason: 'deckLanguageChange', eventId: 'deck', detail: { from: 'de', to: 'fr' } },
      })
    }
  })
})

describe('competing note versions', () => {
  const wording = edit('wording', 5, { targetText: 'salut' }, ['n-a'])
  const translation = edit('translation', 6, { meaning: 'hi' }, ['n-a'])
  const phone = [...base, wording]
  const laptop = [...base, translation]
  const both = { targetText: 'salut', meaning: 'hi' }

  it('pauses on independent edits and accepts the recorded resolution (example 32)', () => {
    expect(competing(phone, laptop)).toEqual(['wording', 'translation'])
    const agreed = edit('agreed', 7, both, ['wording', 'translation'])
    const resolved = combined([...phone, translation, agreed])
    expect(notes(resolved)).toMatchObject([both])
    expect(combined(phone, laptop, [...resolved])).toEqual(resolved)
    expect(ids(resolved)).toEqual(['deck', 'n-a', 'n-b', 'wording', 'translation', 'agreed'])
  })

  it('needs a resolution covering every competing edit', () => {
    const tablet = [...base, edit('tags', 4, { tags: ['greeting'] }, ['n-a'])]
    expect(competing(phone, laptop, tablet)).toEqual(['tags', 'wording', 'translation'])
    const partial = [...phone, translation, edit('partial', 7, both, ['wording', 'translation'])]
    expect(competing(partial, tablet)).toEqual(['tags', 'partial'])
    const agreed = edit('agreed', 8, { ...both, tags: ['greeting'] }, ['tags', 'partial'])
    expect(notes(combined([...partial, tablet[3]!, agreed], phone, tablet))).toMatchObject([{ ...both, tags: ['greeting'] }])
  })

  it('finds edits hidden inside one history', () => {
    expect(competing([...phone, translation])).toEqual(['wording', 'translation'])
  })

  it('accepts a later edit that descends from the other and identical independent edits', () => {
    const later = edit('later', 7, both, ['wording'])
    expect(notes(combined(phone, [...phone, later]))).toMatchObject([both])
    expect(notes(combined(phone, [...base, edit('same', 6, { targetText: 'salut' }, ['n-a'])]))).toMatchObject([{ targetText: 'salut' }])
  })

  it('shows a deletion alongside a competing edit on either side of it', () => {
    expect(competing([...base, remove('gone', 4)], phone)).toEqual(['gone', 'wording'])
    expect(competing([...base, remove('gone', 8)], phone)).toEqual(['wording', 'gone'])
  })

  it('reports a fault that no resolution can fix before asking about versions', () => {
    const other: Event = { ...deck('other-deck', 2), type: 'deckChanged', deck: { id: 'other', schemaVersion: 2, name: 'Other', targetLanguageCode: 'fr', baseLanguageCode: 'en' } } as Event
    const moved = [...base, other, edit('moved', 4, { deckId: 'other' }, ['n-a'])]
    const closed: Event = { id: 'closed', schemaVersion: 2, timestamp: at(8), reportedAt: at(8), parentIds: ['other-deck'], type: 'deckDeleted', deckId: 'other' }
    expect(problem(moved, [...base, other, edit('meaning', 3, { meaning: 'hi' }, ['n-a']), closed])).toMatchObject({ kind: 'combined', error: { reason: 'deletePopulatedDeck', eventId: 'closed' } })
  })

  it('accepts the single continuation of a version 1 history', () => {
    const first = [...base, edit('v1-a', 5, { targetText: 'salut' })]
    const second = [...first, edit('v1-b', 6, both)]
    const third = [...second, edit('v2', 7, { ...both, tags: ['greeting'] }, ['v1-b'])]
    expect(ids(combined(base, first, second, third))).toEqual(ids(third))
  })

  it('never orders divergent version 1 edits by time, but recognises their resolution', () => {
    const one = [...base, edit('one', 5, { targetText: 'salut' })]
    const two = [...base, edit('two', 6, { meaning: 'hi' })]
    expect(competing(one, two)).toEqual(['one', 'two'])
    // A third history holding both cannot show that the author of the second saw the first.
    expect(competing(one, two, [...one, two[3]!])).toEqual(['one', 'two'])
    const resolved = [...one, two[3]!, edit('agreed', 7, both, ['one', 'two'])]
    expect(notes(combined(one, two, resolved))).toMatchObject([both])
  })
})
