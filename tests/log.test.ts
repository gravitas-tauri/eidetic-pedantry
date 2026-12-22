import { describe, expect, it } from 'vitest'
import { historyHeads, normalizeLog, orderingTime, type Change } from '../src/core/log'

const time = (ms: number) => `2026-01-01T00:00:00.00${ms}Z`
const root = { id: 'root', history: 'theme', timestamp: time(0), parentIds: [], value: 'system' }
const a = { ...root, id: 'a', timestamp: time(1), parentIds: ['root'], value: 'dark' }
const b = { ...a, id: 'b' }
const edit = { ...a, id: 'edit', timestamp: time(2), parentIds: ['a'], value: 'light' }
const decision = { ...edit, id: 'decision', timestamp: time(3), parentIds: ['edit', 'b'] }

describe('log union', () => {
  it('is commutative, associative and idempotent even for equal independent choices', () => {
    const left = [root, a]
    const right = [root, b]
    const both = normalizeLog([...left, ...right])
    expect(both).toEqual([root, a, b])
    expect(normalizeLog([...right, ...left])).toEqual(both)
    expect(normalizeLog([...both, ...both])).toEqual(both)
    expect(normalizeLog([...both, edit])).toEqual(normalizeLog([...left, ...normalizeLog([...right, edit])]))
  })

  it('compares structured values by content and preserves inputs on conflict', () => {
    const one = { ...a, value: { x: 1, y: [2, 3] } }
    const two = { ...a, value: { y: [2, 3], x: 1 } }
    expect(normalizeLog([one, two])).toEqual([one])
    two.value.y.reverse()
    const before = structuredClone([one, two])
    expect(() => normalizeLog([one, two])).toThrow('conflictingId')
    expect([one, two]).toEqual(before)
  })
})

describe('history heads', () => {
  it('keeps both branches until a decision incorporates both, including after reimport', () => {
    const branches = [root, b, a, edit]
    expect(historyHeads(branches)).toEqual([b, edit])
    expect(historyHeads([...branches, decision, root, b, a, edit])).toEqual([decision])
    expect(historyHeads([...branches, { ...decision, parentIds: ['edit'] }]).map(x => x.id)).toEqual(['b', 'decision'])
  })

  it('keeps prerequisites and unknown ancestry distinct from superseded changes', () => {
    const legacy = { ...root, id: 'legacy', parentIds: null }
    const other = { ...root, history: 'other', id: 'other', timestamp: time(2), prerequisiteIds: ['a'] }
    expect(historyHeads<Change>([other, a, root, legacy])).toEqual([legacy, a, other])
  })

  it.each([
    [root, { ...a, parentIds: ['missing'] }],
    [root, { ...a, parentIds: ['root', 'root'] }],
    [root, { ...a, history: 'other' }],
    [root, { ...a, timestamp: root.timestamp }],
    [{ ...root, parentIds: ['a'] }, a],
    [root, { ...a, prerequisiteIds: ['missing'] }],
  ])('rejects invalid ancestry %#', (...entries) => {
    expect(() => historyHeads<Change>(entries)).toThrow('invalidAncestry')
  })
})

describe('ordering time', () => {
  it('advances past the latest dependency while preserving the reported reading', () => {
    const reported = time(0)
    expect(orderingTime(reported, [edit, root])).toBe(time(3))
    expect(orderingTime(time(2), [edit])).toBe(time(3))
    expect(orderingTime(time(4), [edit])).toBe(time(4))
    expect(edit.timestamp).toBe(time(2))
  })

  it('ignores a future entry in another history and fails safely at the time limit', () => {
    const future = { ...root, history: 'other', id: 'future', timestamp: '9999-12-31T23:59:59.999Z' }
    const heads = historyHeads([root, future])
    expect(orderingTime(time(1), heads.filter(entry => entry.history === 'theme'))).toBe(time(1))
    expect(() => orderingTime(time(1), heads)).toThrow('Cannot advance')
    expect(() => orderingTime('bad', [])).toThrow('Invalid current timestamp')
    expect(() => orderingTime(time(1), [{ ...root, timestamp: 'bad' }])).toThrow('invalidMetadata')
  })
})
