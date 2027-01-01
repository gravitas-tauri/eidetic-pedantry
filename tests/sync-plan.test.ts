import { describe, expect, it } from 'vitest'
import { reduceEvents, type Event } from '../src/core/events'
import type { JsonValue, Note } from '../src/core/model'
import { defaultPreferences, type Preferences } from '../src/core/preferences'
import { defaultPractice } from '../src/core/selection/practice'
import type { Settings } from '../src/core/storage'
import { recordSettings } from '../src/core/storage/history'
import { planMerge, type MergePlan, type PortableHistory, type MergeChoices } from '../src/core/sync'
import { canonicalPayloadBytes } from '../src/infra/importExport/sync'
import { makeLexeme, makeNote } from './fixtures'
import { at, deck, noteWithCard, review, scheduler } from './restore-fixtures'

const base = [deck('deck', 0), ...noteWithCard('n', 1)]
const theme = (value: Preferences['theme'], rest: Partial<Preferences> = {}): Settings => ({ preferences: { ...defaultPreferences(), ...rest, theme: value } })

function source(prefix: string, minute = 0) {
  let index = 0
  return { now: () => at(minute), generate: () => `${prefix}${++index}` }
}

const unused = {
  now: (): string => { throw new Error('No decision expected') },
  generate: (): string => { throw new Error('No decision expected') },
}

/** Settings changed step by step on one installation, starting from its defaults. */
function installation(prefix: string, steps: readonly Settings[], minute: number, events: readonly Event[] = base): PortableHistory {
  let settings: Settings = {}
  let records = recordSettings([], {}, {}, source(`${prefix}-root`)).records
  steps.forEach((next, i) => {
    records = recordSettings(records, settings, next, source(`${prefix}-${i}-`, minute + i)).records
    settings = next
  })
  return { events, settings, settingsHistory: { version: 1, records }, savedLexemes: [] }
}

function plain(settings: Settings, events: readonly Event[] = []): PortableHistory {
  return { events, settings, settingsHistory: { version: 1, records: [] }, savedLexemes: [] }
}

function plan(histories: readonly PortableHistory[], choices?: MergeChoices, sources = unused) {
  return planMerge(histories, scheduler, sources, choices)
}

function ready(result: MergePlan): PortableHistory {
  if (result.kind !== 'ready') throw new Error(`Unexpected ${result.kind}`)
  return result.history
}

function asked(result: MergePlan) {
  if (result.kind !== 'choices') throw new Error(`Unexpected ${result.kind}`)
  return result
}

/** Choose these values, in the order the conflicts are shown. */
function choose(result: MergePlan, ...values: JsonValue[]): MergeChoices {
  const { basis, conflicts } = asked(result)
  return { basis, optionIds: conflicts.map(({ options }, i) => options.find(option => option.value === values[i])!.id) }
}

const text = (history: PortableHistory) => new TextDecoder().decode(canonicalPayloadBytes({ version: 2, ...history }))
const recordIds = (history: PortableHistory) => history.settingsHistory.records.map(record => record.id)

const phone = installation('phone', [theme('dark')], 5)
const laptop = installation('laptop', [theme('dark'), theme('light')], 5)

describe('independent changes', () => {
  it('combines a saved filter and a setting with their histories (example 13)', () => {
    const filter = { name: 'Verbs', practice: { ...defaultPractice(), objectives: ['recognition' as const, 'production' as const] } }
    const saved: Event = { id: 'filter', schemaVersion: 2, timestamp: at(4), reportedAt: at(4), parentIds: [], type: 'filterSaved', filter }
    const selecting = installation('phone', [], 0, [...base, saved])
    const history = ready(plan([selecting, phone]))
    expect(history.events).toContainEqual(saved)
    expect(history.settings).toEqual(theme('dark'))
    expect(recordIds(history).sort()).toEqual([...new Set([...recordIds(selecting), ...recordIds(phone)])].sort())
    expect(ready(plan([phone, selecting]))).toEqual(history)
  })

  it('combines different preferences and the study session', () => {
    const strict = installation('strict', [{ preferences: { ...defaultPreferences(), strictness: 'strict' } }], 6)
    const session = installation('session', [{ studySession: { size: 12, minimumNew: 3 } }], 7)
    expect(ready(plan([phone, strict, session])).settings).toEqual({ ...theme('dark', { strictness: 'strict' }), studySession: { size: 12, minimumNew: 3 } })
  })

  it('publishes identical bytes for three copies in any order, one twice, and repeats without change (example 24)', () => {
    const lexeme = { lexeme: makeLexeme({ lemma: 'oasis' }), version: '2026-10-01', inLexicon: true }
    const a = { ...phone, events: [...base, review('a', 'n', 6)], settings: { ...phone.settings, custom: { x: 1, y: 2 } } }
    const b = { ...installation('tablet', [{ studySession: { size: 12, minimumNew: 3 } }], 8), savedLexemes: [lexeme] }
    const c = plain({ custom: { y: 2, x: 1 } }, [...base, review('c', 'n', 6)])
    const before = structuredClone([a, b, c])
    const history = ready(plan([a, b, c]))
    expect(history.events.map(event => event.id)).toEqual(['deck', 'n-a', 'n-b', 'a', 'c'])
    expect(history.savedLexemes).toEqual([lexeme])
    expect(history.settings).toEqual({ ...theme('dark'), studySession: { size: 12, minimumNew: 3 }, custom: { x: 1, y: 2 } })
    for (const order of [[c, b, a], [b, a, c, b], [a, c, b], [history], [history, a, b, c]]) expect(text(ready(plan(order)))).toBe(text(history))
    expect([a, b, c]).toEqual(before)
  })

  it('accepts empty histories', () => {
    const empty = plain({})
    expect(ready(plan([]))).toEqual(empty)
    expect(ready(plan([empty, empty]))).toEqual(empty)
    expect(ready(plan([empty, phone])).settings).toEqual(phone.settings)
  })

  it('keeps settings one copy holds at their defaults', () => {
    const settings = { preferences: defaultPreferences(), studySession: { size: 10, minimumNew: 5 } }
    const untouched = { ...installation('tablet', [], 0), settings }
    expect(ready(plan([untouched, plain({})])).settings).toEqual(settings)
  })
})

describe('conflicting choices (example 14)', () => {
  it('asks without writing, in every order, until answered', () => {
    const before = structuredClone([phone, laptop])
    const first = asked(plan([phone, laptop]))
    expect(first.conflicts.map(({ key, options }) => [key, options.map(option => option.value)])).toEqual([['theme', ['dark', 'light']]])
    expect(plan([laptop, phone, laptop])).toEqual(first)
    expect(plan([phone, laptop])).toEqual(first)
    expect([phone, laptop]).toEqual(before)
  })

  it.each(['dark', 'light'] as const)('keeps both histories, records %s once and never asks again', value => {
    const history = ready(plan([phone, laptop], choose(plan([phone, laptop]), value), source('decision', 9)))
    expect(history.settings).toEqual(theme(value))
    const ids = recordIds(history)
    for (const id of [...recordIds(phone), ...recordIds(laptop)]) expect(ids).toContain(id)
    expect(history.settingsHistory.records.filter(record => record.kind === 'decision')).toHaveLength(1)
    // A retry after committing, then the other device's next exchange.
    for (const order of [[history, phone, laptop], [laptop, history], [phone, history]]) expect(text(ready(plan(order)))).toBe(text(history))
  })

  it('asks again if the settings histories changed or a choice is missing', () => {
    const choices = choose(plan([phone, laptop]), 'dark')
    const tablet = installation('tablet', [theme('dark'), theme('light')], 7)
    const fresh = asked(plan([phone, laptop, tablet], choices))
    expect(fresh.basis).not.toBe(choices.basis)
    expect(fresh.conflicts[0]!.options.map(option => option.id)).toEqual(['phone-0-1', 'tablet-1-1'])
    expect(plan([phone, laptop], { ...choices, optionIds: [] })).toEqual(plan([phone, laptop]))
    expect(plan([phone, laptop], { ...choices, optionIds: ['unknown'] })).toEqual(plan([phone, laptop]))
  })

  it('still accepts choices after a new review', () => {
    const choices = choose(plan([phone, laptop]), 'dark')
    const reviewed = { ...phone, events: [...base, review('late', 'n', 9)] }
    const history = ready(plan([reviewed, laptop], choices, source('decision', 9)))
    expect(history.settings).toEqual(theme('dark'))
    expect(history.events.map(event => event.id)).toContain('late')
  })

  it('needs every conflict answered together', () => {
    const a = installation('a', [theme('dark', { strictness: 'strict' })], 5)
    const b = installation('b', [theme('dark', { strictness: 'strict' }), theme('light')], 5)
    const result = plan([a, b])
    expect(asked(result).conflicts.map(conflict => conflict.key)).toEqual(['strictness', 'theme'])
    const choices = choose(result, 'strict', 'light')
    expect(plan([a, b], { ...choices, optionIds: choices.optionIds.slice(0, 1) })).toEqual(result)
    expect(ready(plan([a, b], choices, source('decision', 9))).settings).toEqual(theme('light', { strictness: 'strict' }))
  })

  it('reconciles different decisions made on two devices, but not matching ones', () => {
    const question = plan([phone, laptop])
    const decide = (value: string, prefix: string) => ready(plan([phone, laptop], choose(question, value), source(prefix, 9)))
    const dark = decide('dark', 'one')
    const light = decide('light', 'two')
    const again = plan([dark, light])
    const agreed = ready(plan([dark, light], choose(again, 'light'), source('three', 10)))
    expect(agreed.settings).toEqual(theme('light'))
    expect(text(ready(plan([light, agreed, dark])))).toBe(text(agreed))
    expect(ready(plan([dark, decide('dark', 'four')])).settings).toEqual(theme('dark'))
  })
})

describe('problems', () => {
  const lexeme = (inLexicon: boolean) => [{ lexeme: makeLexeme({ lemma: 'oasis' }), version: '2026-10-01', inLexicon }]

  it('reports each kind of problem before asking for a choice', () => {
    const conflicting = [phone, laptop]
    expect(plan([...conflicting, plain({}, [review('orphan', 'n', 5)])])).toMatchObject({
      kind: 'problem', problem: { kind: 'events', problem: { kind: 'source', source: 2 } },
    })
    expect(plan([{ ...phone, savedLexemes: lexeme(true) }, { ...laptop, savedLexemes: lexeme(false) }])).toMatchObject({
      kind: 'problem', problem: { kind: 'savedLexemes', conflicts: [{ sources: [0, 1] }] },
    })
    expect(plan([...conflicting, plain({ custom: 1 }), plain({ custom: 2 })])).toEqual({
      kind: 'problem', problem: { kind: 'opaqueSettings', conflicts: [{ id: 'custom', sources: [2, 3] }] },
    })
  })

  it('identifies a history that contradicts its settings or lacks records', () => {
    const contradictory = { ...phone, settings: theme('light') }
    const incomplete = { ...phone, settingsHistory: { version: 1 as const, records: phone.settingsHistory.records.slice(-1) } }
    for (const damaged of [contradictory, incomplete]) {
      // Another copy holding the missing records must not hide the damage.
      expect(plan([phone, damaged])).toMatchObject({ kind: 'problem', problem: { kind: 'settingsHistory', sources: [1] } })
    }
  })

  it('identifies the copies that disagree about one record', () => {
    const records = phone.settingsHistory.records.map(record => record.id === 'phone-0-1' ? { ...record, timestamp: at(6) } : record)
    const changed = { ...phone, settingsHistory: { version: 1 as const, records } }
    expect(plan([phone, laptop, changed])).toMatchObject({
      kind: 'problem', problem: { kind: 'settingsHistory', sources: [0, 2], error: { reason: 'conflictingId', id: 'phone-0-1' } },
    })
  })

  it('stops if unreadable preferences would hide recorded changes', () => {
    const unread: Settings = { preferences: { theme: 'sepia' } }
    expect(ready(plan([plain(unread), plain({})])).settings).toEqual(unread)
    expect(plan([plain(unread), { ...phone, settings: unread }])).toMatchObject({ kind: 'problem', problem: { kind: 'settingsHistory', sources: [1] } })
    expect(plan([plain(unread), { ...phone, settings: {} }])).toMatchObject({ kind: 'problem', problem: { kind: 'settingsHistory', sources: [0, 1] } })
  })
})

describe('competing note versions (example 32)', () => {
  const original = makeNote({ id: 'n', targetText: 'front n', meaning: 'back n' })
  const edit = (id: string, minute: number, changes: Partial<Note>, parentIds = ['n-a']): Event =>
    ({ id, schemaVersion: 2, timestamp: at(minute), reportedAt: at(minute), parentIds, type: 'noteEdited', note: { ...original, ...changes } })
  const wording = { ...phone, events: [...base, edit('wording', 5, { targetText: 'salut' })] }
  const meaning = { ...phone, events: [...base, edit('meaning', 6, { meaning: 'hi' })] }
  const both = { ...original, targetText: 'salut', meaning: 'hi' }
  const answer = (result: MergePlan, ...notes: Note[]): MergeChoices => ({ basis: asked(result).basis, optionIds: [], notes })

  it('shows every version with who holds it, in either order, without writing', () => {
    const question = asked(plan([wording, meaning]))
    expect(question.conflicts).toEqual([])
    expect(question.notes).toEqual([{
      noteId: 'n', decks: [expect.objectContaining({ id: 'default' })],
      versions: [
        { note: { ...original, targetText: 'salut' }, changedAt: at(5), sources: [0] },
        { note: { ...original, meaning: 'hi' }, changedAt: at(6), sources: [1] },
      ],
    }])
    const reversed = asked(plan([meaning, wording]))
    expect(reversed.basis).toBe(question.basis)
    expect(reversed.notes[0]!.versions.map(version => version.sources)).toEqual([[1], [0]])
  })

  it('shows equal versions once', () => {
    const same = { ...phone, events: [...base, edit('same', 7, { targetText: 'salut' })] }
    const [note] = asked(plan([wording, meaning, same])).notes
    expect(note!.versions.map(({ changedAt, sources }) => [changedAt, sources])).toEqual([[at(7), [0, 2]], [at(6), [1]]])
  })

  it('records one edit after every version, keeps the originals and never asks again', () => {
    // The clock of this device is behind both edits.
    const history = ready(plan([wording, meaning], answer(plan([wording, meaning]), both), source('agreed', 2)))
    expect(history.events.slice(-1)[0]).toEqual({
      id: 'agreed1', schemaVersion: 2, type: 'noteEdited', note: both, reportedAt: at(2),
      timestamp: new Date(Date.parse(at(6)) + 1).toISOString(), parentIds: ['wording', 'meaning'],
    })
    expect(history.events.map(event => event.id)).toEqual([...base.map(event => event.id), 'wording', 'meaning', 'agreed1'])
    for (const order of [[history, wording, meaning], [meaning, history], [wording, history]]) expect(text(ready(plan(order)))).toBe(text(history))
  })

  it('asks again if a version changed or an answer is missing, but not for unrelated work', () => {
    const choices = answer(plan([wording, meaning]), both)
    const later = { ...phone, events: [...meaning.events, edit('later', 8, { meaning: 'hey' }, ['meaning'])] }
    const fresh = asked(plan([wording, later], choices))
    expect(fresh.notes[0]!.versions.map(({ note }) => note.meaning)).toEqual(['back n', 'hey'])
    expect(plan([wording, meaning], { ...choices, notes: undefined })).toEqual(plan([wording, meaning]))
    expect(plan([wording, meaning], { ...choices, notes: [{ ...both, id: 'other' }] })).toEqual(plan([wording, meaning]))
    const reviewed = { ...meaning, events: [...meaning.events, review('r', 'n', 9)] }
    expect(ready(plan([wording, reviewed], choices, source('agreed', 10))).events.slice(-1)[0]!.id).toBe('agreed1')
  })

  it('asks for notes and settings together and needs both answers (example 46)', () => {
    const other = { ...laptop, events: meaning.events }
    const question = asked(plan([wording, other]))
    expect([question.conflicts.length, question.notes.length]).toEqual([1, 1])
    const choices = { ...choose(question, 'light'), notes: [both] }
    expect(plan([wording, other], { ...choices, notes: [] })).toEqual(question)
    expect(plan([wording, other], { ...choices, optionIds: [] })).toEqual(question)
    const history = ready(plan([wording, other], choices, source('agreed', 10)))
    expect(history.settings).toEqual(theme('light'))
    expect(history.events.slice(-1)[0]).toMatchObject({ note: both })
  })

  it('asks again if the deck of a note is separated while the question is open', () => {
    const before = asked(plan([wording, meaning]))
    const other = { ...phone, events: [deck('german', 2, 'de')] }
    const choices = { basis: before.basis, optionIds: [], notes: [both] }
    const question = asked(plan([wording, meaning, other], choices))
    expect(question.notes[0]!.decks).toMatchObject([{ id: 'default-fr-en' }])
    const agreed = { ...both, deckId: 'default-fr-en' }
    const history = ready(plan([wording, meaning, other], { ...choices, basis: question.basis, notes: [agreed] }, source('agreed', 10)))
    expect(reduceEvents(history.events, scheduler).notes).toEqual([agreed])
  })

  it('leaves out a deck that was deleted after one version left it', () => {
    const travel: Event = { id: 'travel', schemaVersion: 1, timestamp: at(2), type: 'deckChanged', deck: { id: 'travel', schemaVersion: 2, name: 'Travel', targetLanguageCode: 'fr', baseLanguageCode: 'en' } }
    const start = [...base, travel, edit('moved', 3, { deckId: 'travel' })]
    const here = { ...phone, events: [...start, edit('here', 5, { deckId: 'travel', meaning: 'hi' }, ['moved'])] }
    const closed: Event = { id: 'closed', schemaVersion: 2, timestamp: at(7), reportedAt: at(7), parentIds: ['travel'], type: 'deckDeleted', deckId: 'travel' }
    const there = { ...phone, events: [...start, edit('there', 6, {}, ['moved']), closed] }
    const [conflict] = asked(plan([here, there])).notes
    expect(conflict!.versions.map(({ note }) => note.deckId)).toEqual(['travel', 'default'])
    expect(conflict!.decks.map(deck => deck.id)).toEqual(['default'])
    expect(ready(plan([here, there], answer(plan([here, there]), { ...original, meaning: 'hi' }), source('agreed', 9))).events).toHaveLength(9)
  })

  it.each([[4], [8]])('offers a note deleted with its deck, which returns with it (example 56, minute %i)', minute => {
    const travel: Event = { id: 'travel', schemaVersion: 1, timestamp: at(2), type: 'deckChanged', deck: { id: 'travel', schemaVersion: 2, name: 'Travel', targetLanguageCode: 'fr', baseLanguageCode: 'en' } }
    const start = [...base, travel, edit('moved', 3, { deckId: 'travel' })]
    const gone: Event = { id: 'gone', schemaVersion: 2, timestamp: at(5), reportedAt: at(5), parentIds: ['moved'], type: 'noteDeleted', noteId: 'n' }
    const closed: Event = { id: 'closed', schemaVersion: 2, timestamp: at(6), reportedAt: at(6), parentIds: ['travel'], type: 'deckDeleted', deckId: 'travel' }
    const here = { ...phone, events: [...start, gone, closed] }
    const kept = { ...original, deckId: 'travel', meaning: 'hi' }
    const there = { ...phone, events: [...start, edit('there', minute, kept, ['moved'])] }
    const question = plan([here, there])
    expect(asked(question).notes).toMatchObject([{ decks: [{ id: 'travel', name: 'Travel' }], deletion: {}, versions: [{ note: kept }] }])
    for (const answered of [kept, null]) {
      const history = ready(plan([here, there], { basis: asked(question).basis, optionIds: [], notes: [answered] }, source('agreed', 10)))
      const { notes, decks } = reduceEvents(history.events, scheduler)
      expect(notes).toEqual(answered ? [kept] : [])
      expect(decks.map(deck => deck.id)).toEqual(answered ? ['default', 'travel'] : ['default'])
      for (const order of [[history, here], [there, history]]) expect(text(ready(plan(order)))).toBe(text(history))
    }
  })

  describe('with a deletion (example 51)', () => {
    const gone = (minute: number): Event => ({ id: 'gone', schemaVersion: 2, timestamp: at(minute), reportedAt: at(minute), parentIds: ['n-a'], type: 'noteDeleted', noteId: 'n' })
    const removed = { ...phone, events: [...base, gone(7)] }

    it('describes the deletion apart from the versions, in either order', () => {
      expect(asked(plan([removed, wording])).notes).toEqual([{
        noteId: 'n', decks: [expect.objectContaining({ id: 'default' })], deletion: { changedAt: at(7), sources: [0] },
        versions: [{ note: { ...original, targetText: 'salut' }, changedAt: at(5), sources: [1] }],
      }])
      const again = { ...phone, events: [...base, { ...gone(9), id: 'again' }] }
      const [note] = asked(plan([wording, meaning, removed, again])).notes
      expect(note!.versions).toHaveLength(2)
      expect(note!.deletion).toEqual({ changedAt: at(9), sources: [2, 3] })
    })

    it.each([[3], [7]])('keeps the note or the deletion and never asks again (deleted at minute %i)', minute => {
      const other = { ...phone, events: [...base, gone(minute)] }
      const question = plan([wording, other])
      for (const answered of [{ ...original, targetText: 'salut', meaning: 'hi' }, null]) {
        const choices = { basis: asked(question).basis, optionIds: [], notes: [answered] }
        const history = ready(plan([wording, other], choices, source('agreed', 10)))
        const last = history.events.slice(-1)[0]!
        expect(last).toMatchObject(answered ? { type: 'noteEdited', note: answered } : { type: 'noteDeleted', noteId: 'n' })
        expect('parentIds' in last && [...last.parentIds].sort()).toEqual(['gone', 'wording'])
        expect(history.events).toHaveLength(base.length + 3)
        for (const order of [[history, wording, other], [other, history], [wording, history]]) expect(text(ready(plan(order)))).toBe(text(history))
      }
    })

    it.each([[1, 1], [2, 1], [1, 2], [2, 2]] as const)('keeps the note after two deletions were combined earlier (versions %i and %i)', (first, second) => {
      const deletion = (id: string, minute: number, version: 1 | 2): Event => version === 2
        ? { ...gone(minute), id } : { id, schemaVersion: 1, timestamp: at(minute), type: 'noteDeleted', noteId: 'n' }
      const a = { ...phone, events: [...base, deletion('a', 3, first)] }
      const b = { ...phone, events: [...base, deletion('b', 4, second)] }
      const deleted = ready(plan([a, b]))
      const kept = { ...original, targetText: 'salut' }
      const history = ready(plan([deleted, wording], answer(plan([deleted, wording]), kept), source('agreed', 10)))
      expect(history.events.slice(-1)[0]).toMatchObject({ parentIds: ['a', 'b', 'wording'] })
      expect(reduceEvents(history.events, scheduler).notes).toEqual([kept])
      expect(text(ready(plan([deleted, history, wording])))).toBe(text(history))
    })

    it('accepts a deletion only as an answer to a question that showed one', () => {
      const question = plan([wording, meaning])
      expect(plan([wording, meaning], { basis: asked(question).basis, optionIds: [], notes: [null] })).toEqual(question)
    })

    it('asks nothing when both deleted the note', () => {
      const again = { ...phone, events: [...base, { ...gone(9), id: 'again' }] }
      expect(ready(plan([removed, again])).events).toHaveLength(base.length + 2)
    })
  })

  it('reports other problems before asking', () => {
    expect(plan([{ ...wording, settings: { ...wording.settings, custom: 1 } }, { ...meaning, settings: { ...meaning.settings, custom: 2 } }]))
      .toMatchObject({ kind: 'problem', problem: { kind: 'opaqueSettings' } })
  })
})
