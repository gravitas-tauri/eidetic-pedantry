import { describe, expect, it } from 'vitest'
import { mergeEvents, reduceEvents, type Event } from '../src/core/events'
import type { Deck, Note } from '../src/core/model'
import { expectationOf, planRestore } from '../src/core/restore'
import { defaultPractice } from '../src/core/selection/practice'
import type { DeckCommand } from '../src/core/storage'
import { StaleDeckError } from '../src/core/storage'
import { combineLogs } from '../src/core/sync'
import { readJsonBackup, writeJsonBackup } from '../src/infra/importExport/json'
import { createMemoryStorage } from '../src/infra/storage/memory'
import { loggedFilters } from '../src/infra/storage/sessionFilters'
import { makeDeck, makeDeckEvent, makeNoteEvents, makeReview } from './fixtures'
import { at, scheduler } from './restore-fixtures'

const travel = makeDeck({ id: 'travel', name: 'Travel' })
let sequence = 0

/** One installation, changed through storage as the app does. */
async function device(events: readonly Event[] = []) {
  const storage = createMemoryStorage(scheduler)
  if (events.length) await storage.appendEvents(events)
  const change = (command: DeckCommand, minute: number) => storage.appendDeckChange(command, `change-${++sequence}`, at(minute))
  const find = async (id: string) => (await storage.readLibrary()).decks.find(deck => deck.id === id)!
  return {
    storage, find,
    log: () => storage.readEvents(),
    decks: async () => (await storage.readLibrary()).decks,
    create: (deck: Deck, minute: number) => change({ kind: 'create', deck }, minute),
    rename: async (id: string, name: string, minute: number, description?: string) =>
      change({ kind: 'rename', expected: await find(id), name, ...(description !== undefined && { description }) }, minute),
    cardTypes: async (id: string, cardTypes: Deck['cardTypes'] & {}, minute: number) =>
      change({ kind: 'defaults', expected: await find(id), cardTypes }, minute),
    remove: async (id: string, minute: number) => change({ kind: 'delete', expected: await find(id) }, minute),
    add: (id: string, deckId: string, minute: number) => storage.appendEvents(noteIn(id, deckId, minute)),
  }
}

/** A note with one card that has been reviewed. */
function noteIn(id: string, deckId: string, minute: number): Event[] {
  return [
    ...makeNoteEvents({ note: { id, deckId }, card: { id: `${id}-card` }, timestamp: at(minute), noteEventId: `${id}-1`, cardEventId: `${id}-2` }),
    { id: `${id}-3`, schemaVersion: 1, timestamp: at(minute), type: 'cardReviewed', review: makeReview({ id: `${id}-review`, cardId: `${id}-card`, timestamp: at(minute) }) },
  ]
}

function permutations<T>(items: readonly T[]): T[][] {
  return items.length < 2 ? [[...items]]
    : items.flatMap((item, i) => permutations([...items.slice(0, i), ...items.slice(i + 1)]).map(rest => [item, ...rest]))
}

/**
 * Combine in every order, repeat with the result, and restore each pair in both directions.
 * Expects one result throughout, with every note, card and review kept.
 */
async function converge(...logs: (readonly Event[])[]) {
  const combine = (order: readonly (readonly Event[])[]) => {
    const result = combineLogs(order, scheduler)
    if (!result.ok) throw new Error(`Unexpected problem: ${result.problem.kind}`)
    return result.events
  }
  const events = combine(logs)
  for (const order of permutations(logs)) {
    expect(combine(order)).toEqual(events)
    expect(combine([events, ...order])).toEqual(events)
    // Devices can also meet in turn.
    expect(reduceEvents(order.reduce((all, log) => combine([all, log])), scheduler)).toEqual(reduceEvents(events, scheduler))
  }
  const state = reduceEvents(events, scheduler)
  const separate = logs.map(log => reduceEvents(log, scheduler))
  for (const kind of ['notes', 'cards', 'reviews'] as const) {
    const held = new Set(separate.flatMap(each => each[kind].map(item => item.id)))
    expect(new Set(state[kind].map(item => item.id))).toEqual(held)
  }
  if (logs.length === 2) for (const [local, other] of permutations(logs)) {
    const storage = createMemoryStorage(scheduler)
    await storage.appendEvents(local!)
    const backup = readJsonBackup(writeJsonBackup([...other!], {}))
    const check = planRestore({ events: local!, settings: {} }, backup, scheduler)
    if (!check.ok) throw new Error(`Unexpected problem: ${check.problem.kind}`)
    await storage.restoreBackup(backup, expectationOf(check.plan))
    expect(mergeEvents(await storage.readEvents(), [])).toEqual(events)
    expect(check.plan.decksAfter).toBe(state.decks.length)
    const again = planRestore({ events: await storage.readEvents(), settings: {} }, backup, scheduler)
    expect(again).toMatchObject({ ok: true, plan: { events: [] } })
  }
  return { events, ...state }
}

const names = (decks: readonly Deck[]) => decks.map(({ id, name }) => [id, name])
const places = (notes: readonly Note[]) => Object.fromEntries(notes.map(note => [note.id, note.deckId]))

describe('decks with the same name', () => {
  it('numbers the deck created later and keeps both languages and notes', async () => {
    const phone = await device()
    await phone.create({ ...travel, id: 'z', targetLanguageCode: 'de', baseLanguageCode: 'fr' }, 1)
    await phone.add('p', 'z', 2)
    const laptop = await device()
    await laptop.create({ ...travel, id: 'a', name: 'TRAVEL', targetLanguageCode: 'it', baseLanguageCode: 'en' }, 3)
    await laptop.add('l', 'a', 4)
    const { decks, notes } = await converge(await phone.log(), await laptop.log())
    expect(decks).toMatchObject([
      { id: 'z', name: 'Travel', targetLanguageCode: 'de', baseLanguageCode: 'fr' },
      { id: 'a', name: 'TRAVEL 2', targetLanguageCode: 'it', baseLanguageCode: 'en' },
    ])
    expect(places(notes)).toEqual({ p: 'z', l: 'a' })
  })

  it('numbers by creation when a rename causes the clash', async () => {
    const phone = await device([makeDeckEvent({ id: 'old', name: 'Trips' }, 'old', at(0))])
    const laptop = await device(await phone.log())
    await laptop.create(travel, 1)
    await phone.rename('old', 'Travel', 5)
    expect(names((await converge(await phone.log(), await laptop.log())).decks)).toEqual([['old', 'Travel'], ['travel', 'Travel 2']])
  })

  it('skips numbers that are taken, across three devices', async () => {
    const logs = []
    for (const [i, name] of ['Travel', 'Travel', 'Travel'].entries()) {
      const each = await device()
      await each.create({ ...travel, id: `d${i}`, name }, i + 1)
      if (i === 2) await each.create({ ...travel, id: 'named', name: 'Travel 2' }, 9)
      logs.push(await each.log())
    }
    expect(names((await converge(...logs)).decks)).toEqual([['d0', 'Travel'], ['d1', 'Travel 3'], ['d2', 'Travel 4'], ['named', 'Travel 2']])
  })

  it('lets the person rename either, and never saves a number they did not enter', async () => {
    const both = [makeDeckEvent(travel, 'a', at(1)), makeDeckEvent({ ...travel, id: 'later' }, 'b', at(2))]
    const first = await device(both)
    await expect(first.rename('later', 'Travel', 3)).rejects.toBeInstanceOf(StaleDeckError)
    await expect(first.rename('later', 'Travel 2', 3)).rejects.toBeInstanceOf(StaleDeckError)
    await first.cardTypes('later', ['production'], 4)
    await first.rename('later', 'Travel 2', 5, 'A guide')
    expect(await first.find('later')).toMatchObject({ name: 'Travel 2', description: 'A guide', cardTypes: ['production'] })
    await first.rename('travel', 'Holiday', 6)
    expect(names(await first.decks())).toEqual([['travel', 'Holiday'], ['later', 'Travel']])
    const second = await device(both)
    await second.rename('later', 'Work', 3)
    expect(names(await second.decks())).toEqual([['travel', 'Travel'], ['later', 'Work']])
  })
})

describe('a deck deleted on one device', () => {
  async function pair() {
    const phone = await device()
    await phone.create(travel, 1)
    return [phone, await device(await phone.log())] as const
  }

  it.each([[3], [8]])('stays if the other device added a note (minute %i)', async minute => {
    const [phone, laptop] = await pair()
    await phone.remove('travel', 5)
    await laptop.add('n', 'travel', minute)
    const { decks, notes } = await converge(await phone.log(), await laptop.log())
    expect(decks).toEqual([travel])
    expect(places(notes)).toEqual({ n: 'travel' })
  })

  it('stays if the other device moved a note into it', async () => {
    const home = makeDeckEvent({}, '0', at(0))
    const start = [home, makeDeckEvent(travel, 'create', at(1)), ...noteIn('n', 'default', 2)]
    const phone = await device(start)
    const laptop = await device(start)
    await phone.remove('travel', 5)
    const [note] = await laptop.storage.readNotes()
    await laptop.storage.appendNoteEdit(note!, { ...note!, deckId: 'travel' }, 'move', at(4))
    const { decks, notes } = await converge(await phone.log(), await laptop.log())
    expect(decks.map(deck => deck.id)).toEqual(['default', 'travel'])
    expect(places(notes)).toEqual({ n: 'travel' })
  })

  it.each([[3], [8]])('stays deleted if the other device only renamed it (minute %i)', async minute => {
    const [phone, laptop] = await pair()
    await phone.remove('travel', 5)
    await laptop.rename('travel', 'Holiday', minute)
    expect((await converge(await phone.log(), await laptop.log())).decks).toEqual([])
  })

  it('keeps a new name if the deck stays', async () => {
    const [phone, laptop] = await pair()
    await phone.remove('travel', 5)
    await laptop.rename('travel', 'Holiday', 3)
    await laptop.add('n', 'travel', 4)
    expect(names((await converge(await phone.log(), await laptop.log())).decks)).toEqual([['travel', 'Holiday']])
  })

  it('stays deleted if both devices deleted it, and frees its name', async () => {
    const [phone, laptop] = await pair()
    await phone.remove('travel', 5)
    await laptop.remove('travel', 6)
    await laptop.create({ ...travel, id: 'new' }, 7)
    expect(names((await converge(await phone.log(), await laptop.log())).decks)).toEqual([['new', 'Travel']])
  })

  it('goes once its last note goes, unless someone changed the deck since', async () => {
    const [phone, laptop] = await pair()
    await phone.remove('travel', 5)
    await laptop.add('n', 'travel', 6)
    const { events } = await converge(await phone.log(), await laptop.log())
    for (const changed of [false, true]) {
      const merged = await device(events)
      if (changed) await merged.rename('travel', 'Holiday', 7)
      await merged.storage.appendNoteDeletion((await merged.storage.readNotes())[0]!, 'gone', at(8))
      expect(names(await merged.decks())).toEqual(changed ? [['travel', 'Holiday']] : [])
    }
  })

  it('still refuses a note or deletion from an out-of-date screen', async () => {
    const [phone] = await pair()
    await phone.add('kept', 'travel', 2)
    const gone: Event = { id: 'gone', schemaVersion: 2, timestamp: at(5), reportedAt: at(5), parentIds: ['change'], type: 'deckDeleted', deckId: 'travel' }
    const created = (await phone.log())[0]!.id
    await expect(phone.storage.appendEvent({ ...gone, parentIds: [created] } as Event)).rejects.toBeInstanceOf(StaleDeckError)
    const [, other] = await pair()
    await other.remove('travel', 5)
    const before = await other.log()
    await expect(other.add('n', 'travel', 6)).rejects.toBeInstanceOf(StaleDeckError)
    expect(await other.log()).toEqual(before)
  })
})

describe('independent changes to one deck', () => {
  async function pair() {
    const phone = await device()
    await phone.create({ ...travel, description: 'Guide', cardTypes: ['recognition'] }, 1)
    return [phone, await device(await phone.log())] as const
  }

  it.each([[3], [8]])('keeps changes to different details (rename at minute %i)', async minute => {
    const [phone, laptop] = await pair()
    await phone.rename('travel', 'Holiday', minute)
    await laptop.cardTypes('travel', ['production'], 5)
    expect((await converge(await phone.log(), await laptop.log())).decks).toEqual([
      { ...travel, name: 'Holiday', description: 'Guide', cardTypes: ['production'] },
    ])
  })

  it('takes the later change to the same detail and keeps a cleared description', async () => {
    const [phone, laptop] = await pair()
    await phone.rename('travel', 'Holiday', 6)
    await laptop.rename('travel', 'Trips', 4, '')
    expect((await converge(await phone.log(), await laptop.log())).decks).toEqual([{ ...travel, name: 'Holiday', cardTypes: ['recognition'] }])
  })

  it('follows every combined change with the next one', async () => {
    const [phone, laptop] = await pair()
    await phone.rename('travel', 'Holiday', 3)
    await laptop.cardTypes('travel', ['production'], 4)
    const merged = await device((await converge(await phone.log(), await laptop.log())).events)
    await merged.rename('travel', 'Travel', 6)
    // The laptop has not seen either change.
    await laptop.rename('travel', 'Travel', 7, 'Notes')
    const { decks } = await converge(await merged.log(), await laptop.log())
    expect(decks).toEqual([{ ...travel, description: 'Notes', cardTypes: ['production'] }])
  })

  it('does not let a deck created on another device undo a change', async () => {
    const create = (id: string, minute: number): Event => ({
      ...makeDeckEvent({}, id, at(minute)), schemaVersion: 2, parentIds: [], reportedAt: at(minute),
    })
    const phone = await device([create('phone', 1)])
    await phone.cardTypes('default', ['production'], 2)
    expect((await converge(await phone.log(), [create('laptop', 5)])).decks).toEqual([makeDeck({ cardTypes: ['production'] })])
  })
})

describe('earlier Default decks with different languages', () => {
  const german = makeDeckEvent({ targetLanguageCode: 'de', baseLanguageCode: 'fr' }, 'german', at(1))
  const italian = makeDeckEvent({ targetLanguageCode: 'it', baseLanguageCode: 'en' }, 'italian', at(3))
  const spanish = makeDeckEvent({ targetLanguageCode: 'es', baseLanguageCode: 'en' }, 'spanish', at(2))
  const phone = [german, ...noteIn('p', 'default', 5)]
  const laptop = [italian, ...noteIn('l', 'default', 4)]

  it('keeps the first and names the other after its language', async () => {
    const { decks, notes } = await converge(phone, laptop)
    expect(decks).toEqual([{ ...german.deck, id: 'default-de-fr' }, { ...italian.deck, id: 'default-it-en', name: 'Italian' }])
    expect(places(notes)).toEqual({ p: 'default-de-fr', l: 'default-it-en' })
  })

  it('keeps links and grammar cards, which depend on the language', async () => {
    const french = makeDeckEvent({ targetLanguageCode: 'fr', baseLanguageCode: 'en' }, 'french', at(3))
    const added = noteIn('l', 'default', 4)
    if (added[0]!.type === 'noteAdded') added[0]!.note.grammar = { pos: 'noun', gender: 'f' }
    const link: Event = { id: 'link', schemaVersion: 1, timestamp: at(7), type: 'noteLinked', noteId: 'l', lexemeId: 'fr:maison:noun:f', side: 'target', via: 'person' }
    const plural: Event = { id: 'plural', schemaVersion: 1, timestamp: at(8), type: 'cardAdded', card: {
      id: 'plural-card', schemaVersion: 2, noteId: 'l', type: 'plural', form: { lexemeId: 'fr:maison:noun:f', features: 'pl', prompt: 'maison', answers: ['maisons'] },
    } }
    const { decks, cards, links } = await converge(phone, [french, ...added, link, plural])
    expect(names(decks)).toEqual([['default-de-fr', 'Default'], ['default-fr-en', 'French']])
    expect(links.get('l')).toMatchObject({ lexemeId: 'fr:maison:noun:f' })
    expect(cards.map(card => card.id)).toContain('plural-card')
  })

  it('separates empty decks too', async () => {
    expect(names((await converge([german], [italian])).decks)).toEqual([['default-de-fr', 'Default'], ['default-it-en', 'Italian']])
  })

  it('reaches the same decks when three devices meet in any order', async () => {
    const { decks, notes } = await converge(laptop, [spanish, ...noteIn('s', 'default', 6)], phone)
    expect(names(decks)).toEqual([['default-de-fr', 'Default'], ['default-es-en', 'Spanish'], ['default-it-en', 'Italian']])
    expect(places(notes)).toEqual({ p: 'default-de-fr', s: 'default-es-en', l: 'default-it-en' })
  })

  describe('when two of three share languages', () => {
    const second = makeDeckEvent({ targetLanguageCode: 'de', baseLanguageCode: 'fr' }, 'second', at(4))
    const tablet = [second, ...noteIn('t', 'default', 6)]
    const expected = { p: 'default-de-fr', t: 'default-de-fr', l: 'default-it-en' }

    it('reaches the same decks in any order', async () => {
      const { decks, notes } = await converge(phone, laptop, tablet)
      expect(names(decks)).toEqual([['default-de-fr', 'Default'], ['default-it-en', 'Italian']])
      expect(places(notes)).toEqual(expected)
    })

    it.each(['rename', 'card types', 'delete'])('accepts a change (%s) made before the device saw the separation', async change => {
      const partial = (await converge(laptop, tablet)).events
      expect(names(reduceEvents(partial, scheduler).decks)).toEqual([['default-it-en', 'Default'], ['default-de-fr', 'German']])
      // One device knows only its own deck, and another has already combined with the phone.
      for (const start of [change === 'delete' ? [second] : tablet, (await converge(phone, tablet)).events]) {
        const behind = await device(start)
        if (change === 'rename') await behind.rename('default', 'Reise', 20)
        else if (change === 'card types') await behind.cardTypes('default', ['production'], 20)
        else if (start.length === 1) await behind.remove('default', 20)
        const { decks, notes } = await converge(phone, partial, await behind.log())
        expect(places(notes)).toEqual(expected)
        expect(names(decks)).toEqual([['default-de-fr', change === 'rename' ? 'Reise' : 'Default'], ['default-it-en', 'Italian']])
        if (change === 'card types') expect(decks[0]!.cardTypes).toEqual(['production'])
      }
    })

    it('never saves the language as a name the person entered', async () => {
      const merged = await device((await converge(laptop, tablet)).events)
      await merged.cardTypes('default-de-fr', ['production'], 20)
      expect(await merged.find('default-de-fr')).toMatchObject({ name: 'German', cardTypes: ['production'] })
      expect(names((await converge(phone, await merged.log())).decks)).toEqual([['default-de-fr', 'Default'], ['default-it-en', 'Italian']])
    })
  })

  it('keeps later work with its own deck before and after the devices combine', async () => {
    const merged = await device((await converge(phone, laptop)).events)
    await merged.add('m', 'default-it-en', 20)
    const note = (await merged.storage.readNotes()).find(item => item.id === 'l')!
    await merged.storage.appendNoteEdit(note, { ...note, meaning: 'house' }, 'edit', at(21))
    await merged.cardTypes('default-it-en', ['production'], 22)
    // The laptop has not combined yet, so it still calls its deck Default.
    const behind = await device(laptop)
    await behind.add('late', 'default', 23)
    await behind.rename('default', 'Viaggi', 24)
    const { decks, notes } = await converge(await merged.log(), await behind.log())
    expect(decks).toEqual([{ ...german.deck, id: 'default-de-fr' }, { ...italian.deck, id: 'default-it-en', name: 'Viaggi', cardTypes: ['production'] }])
    expect(places(notes)).toEqual({ p: 'default-de-fr', l: 'default-it-en', m: 'default-it-en', late: 'default-it-en' })
    expect(notes.find(item => item.id === 'l')!.meaning).toBe('house')
  })

  it('keeps a name the person chose, and a deletion with the right deck', async () => {
    const named = await device(laptop)
    await named.rename('default', 'Travel', 9)
    expect(names((await converge(phone, await named.log())).decks)).toEqual([['default-de-fr', 'Default'], ['default-it-en', 'Travel']])
    const emptied = await device([italian])
    await emptied.remove('default', 9)
    expect(names((await converge(phone, await emptied.log())).decks)).toEqual([['default-de-fr', 'Default']])
  })

  it('compares edits of one note whichever ID the deck had at the time', async () => {
    const merged = await device((await converge(phone, laptop)).events)
    const behind = await device(laptop)
    for (const [each, minute] of [[merged, 20], [behind, 21]] as const) {
      const note = (await each.storage.readNotes()).find(item => item.id === 'l')!
      await each.storage.appendNoteEdit(note, { ...note, meaning: 'house' }, `edit-${minute}`, at(minute))
    }
    expect((await converge(await merged.log(), await behind.log())).notes.find(item => item.id === 'l')).toMatchObject({ meaning: 'house', deckId: 'default-it-en' })
  })

  it('points saved filters at the deck they were made for', async () => {
    const filter = (id: string): Event => ({
      id, schemaVersion: 2, timestamp: at(8), reportedAt: at(8), parentIds: [], type: 'filterSaved',
      filter: { name: id, practice: { ...defaultPractice(), decks: ['default'] } },
    })
    const { events } = await converge([...phone, filter('Deutsch')], [...laptop, filter('Italiano')])
    const { storage } = await device(events)
    const local = new Map<string, string>()
    const previous = globalThis.localStorage
    globalThis.localStorage = { getItem: (key: string) => local.get(key) ?? null, setItem: (key: string, value: string) => { local.set(key, value) } } as Storage
    try {
      const { saved } = await loggedFilters(() => ({ storage, clock: { now: () => at(9) }, ids: { generate: () => 'unused' } })).update(data => data)
      expect(saved.map(item => [item.name, item.practice.decks])).toEqual([['Deutsch', ['default-de-fr']], ['Italiano', ['default-it-en']]])
    } finally {
      globalThis.localStorage = previous
    }
    expect(await storage.readEvents()).toEqual(events)
  })

  it('round-trips the separation and rejects one without its event', async () => {
    const { events } = await converge(phone, laptop)
    expect(readJsonBackup(writeJsonBackup([...events], {})).events).toEqual(events)
    const separation = events.find(event => event.type === 'deckSeparated' && event.eventId === 'italian')!
    expect(() => reduceEvents([german, separation], scheduler)).toThrow('Invalid event ancestry')
    for (const broken of [{ ...separation, newDeckId: '' }, { ...separation, eventId: undefined }, { ...separation, schemaVersion: 1 }]) {
      expect(() => readJsonBackup(JSON.stringify({ version: 2, events: [...phone, ...laptop, broken], settings: {}, settingsHistory: { version: 1, records: [] } }))).toThrow()
    }
  })
})
