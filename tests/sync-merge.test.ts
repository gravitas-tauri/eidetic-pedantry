import { describe, expect, it } from 'vitest'
import type { SavedLexeme } from '../src/core/ports/LexiconStore'
import { defaultPreferences } from '../src/core/preferences'
import type { Settings } from '../src/core/storage'
import { mergeOpaqueSettings, mergeSavedLexemes } from '../src/core/sync'
import { makeLexeme } from './fixtures'

function saved(lemma: string, version: string, plural = `${lemma}s`, inLexicon = true): SavedLexeme {
  return { lexeme: makeLexeme({ lemma, forms: { pl: [plural] } }), version, inLexicon }
}

const id = (lemma: string) => makeLexeme({ lemma }).id
const conflict = (...conflicts: { id: string, sources: number[] }[]) => ({ ok: false, conflicts })

describe('saved lexemes', () => {
  it('fills missing entries in ID order from either side (example 6)', () => {
    const phone = [saved('zoo', '2026-10-01')]
    const laptop = [saved('oasis', '2026-10-01')]
    const expected = { ok: true, value: [laptop[0], phone[0]] }
    expect(mergeSavedLexemes([phone, laptop, []])).toEqual(expected)
    expect(mergeSavedLexemes([[], laptop, phone, laptop])).toEqual(expected)
    expect(mergeSavedLexemes([])).toEqual({ ok: true, value: [] })
  })

  it('keeps the newest version in every order, whatever older copies hold (example 15)', () => {
    const old = [saved('oasis', '2026-10-01', 'old')]
    const other = [saved('oasis', '2026-10-01', 'other')]
    // A timestamp follows a plain date on the same day.
    const newest = [saved('oasis', '2026-10-01T00:00:00.000Z', 'new', false)]
    for (const order of [[old, other, newest], [newest, old, other], [other, newest, old]]) {
      expect(mergeSavedLexemes(order)).toEqual({ ok: true, value: newest })
    }
  })

  it('accepts equal copies whatever their key order', () => {
    const item = saved('oasis', '2026-10-01')
    const { lexeme, version, inLexicon } = item
    expect(mergeSavedLexemes([[item], [{ inLexicon, version, lexeme }]])).toEqual({ ok: true, value: [item] })
  })

  it('identifies every entry whose newest copies differ (example 27)', () => {
    const sources = [
      [saved('zoo', '2026-10-02'), saved('oasis', '2026-10-02', 'one')],
      [saved('oasis', '2026-10-01', 'old'), saved('port', '2026-10-01')],
      [saved('oasis', '2026-10-02', 'two'), saved('zoo', '2026-10-02', 'zoos', false)],
    ]
    const before = structuredClone(sources)
    expect(mergeSavedLexemes(sources)).toEqual(conflict({ id: id('oasis'), sources: [0, 2] }, { id: id('zoo'), sources: [0, 2] }))
    expect(sources).toEqual(before)
  })

  it('picks the same copy of a word that left the lexicon, whatever the order (example 62)', () => {
    const copies = ['one', 'two', 'three'].map(plural => [saved('oasis', '2026-10-02', plural, false)])
    const [one, two, three] = copies as [SavedLexeme[], SavedLexeme[], SavedLexeme[]]
    const older = [saved('oasis', '2026-10-01', 'zzz')]
    for (const order of [[one, two, three, older], [two, three, one], [older, three, one, two, one]]) {
      expect(mergeSavedLexemes(order)).toEqual({ ok: true, value: two })
    }
    // Still published at that version according to one copy.
    expect(mergeSavedLexemes([one, two, [saved('oasis', '2026-10-02', 'two')]])).toEqual(conflict({ id: id('oasis'), sources: [0, 1, 2] }))
  })
})

describe('opaque settings', () => {
  it('keeps unknown keys from every side and leaves out known settings', () => {
    const phone: Settings = { preferences: defaultPreferences(), studySession: { size: 5, minimumNew: 1 }, shared: { a: 1, b: [1, 2] }, phone: null }
    const laptop: Settings = { preferences: { ...defaultPreferences(), theme: 'dark' }, studySession: { size: 9, minimumNew: 1 }, shared: { b: [1, 2], a: 1 }, laptop: false }
    const expected = { ok: true, value: { laptop: false, phone: null, shared: { a: 1, b: [1, 2] } } }
    expect(mergeOpaqueSettings([phone, laptop])).toEqual(expected)
    expect(mergeOpaqueSettings([laptop, {}, phone, laptop])).toEqual(expected)
  })

  it('identifies every disagreement, including array order (example 27)', () => {
    const sources: Settings[] = [{ z: [1, 2], a: 1, same: 1 }, { same: 1 }, { z: [2, 1], a: null, same: 1 }]
    expect(mergeOpaqueSettings(sources)).toEqual(conflict({ id: 'a', sources: [0, 2] }, { id: 'z', sources: [0, 2] }))
  })

  it('never drops preferences it cannot read', () => {
    const unread: Settings = { preferences: { theme: 'sepia' } }
    expect(mergeOpaqueSettings([unread, {}])).toEqual({ ok: true, value: unread })
    expect(mergeOpaqueSettings([{ preferences: defaultPreferences() }, unread])).toEqual(conflict({ id: 'preferences', sources: [0, 1] }))
  })

  it('leaves out card states, unless one cannot be read', () => {
    const key = 'cardVisibility:n-card'
    expect(mergeOpaqueSettings([{ [key]: 'suspended' }, { [key]: 'active' }, { [key]: '2026-01-02T00:00:00.000Z' }])).toEqual({ ok: true, value: {} })
    expect(mergeOpaqueSettings([{ [key]: 'suspended' }, { [key]: 'later' }])).toEqual(conflict({ id: key, sources: [0, 1] }))
  })

  it('treats a __proto__ key as an ordinary setting', () => {
    const result = mergeOpaqueSettings([JSON.parse('{"__proto__":{"a":1}}') as Settings, {}])
    expect(JSON.stringify(result)).toBe('{"ok":true,"value":{"__proto__":{"a":1}}}')
  })
})
