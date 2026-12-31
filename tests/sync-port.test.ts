import { describe, expect, it } from 'vitest'
import type { Sync, SyncWriteResult } from '../src/core/ports/Sync'
import { memorySyncCollection } from './memory-sync'

function written(result: SyncWriteResult) {
  if (result.kind !== 'ok') throw new Error(result.kind)
  return result.value
}

function syncContract(collection: () => (owner: string) => Sync) {
  it('keeps simultaneous same-name publications distinct and restricts replacement', async () => {
    const connect = collection()
    const phone = connect('phone')
    const laptop = connect('laptop')
    const [a, b] = await Promise.all([
      phone.create('history', 'ABCD'),
      laptop.create('history', 'ABCE'),
    ])
    const first = written(a)
    const second = written(b)
    expect(first.id).not.toBe(second.id)
    expect(first).toMatchObject({ name: 'history', owner: 'phone' })
    expect(second).toMatchObject({ name: 'history', owner: 'laptop' })

    const reader = connect('new')
    const listing = await reader.enumerate()
    if (listing.kind !== 'ok') throw new Error(listing.kind)
    expect(listing.value).toHaveLength(2)
    expect(listing.value).toEqual(expect.arrayContaining([first, second]))

    expect(await laptop.replace(first.id, 'ABCE')).toEqual({ kind: 'rejected' })
    expect(await reader.read(first.id)).toEqual({
      kind: 'ok', value: { ...first, contents: 'ABCD' },
    })
    const updated = written(await laptop.replace(second.id, 'ABCDE'))
    expect(updated).toEqual({ ...second, revision: expect.any(String) })
    expect(updated.revision).not.toBe(second.revision)
    expect(await reader.read(second.id)).toEqual({
      kind: 'ok', value: { ...updated, contents: 'ABCDE' },
    })
    expect(await reader.read(first.id)).toEqual({
      kind: 'ok', value: { ...first, contents: 'ABCD' },
    })
  })

  it('never creates a copy by replacing a missing ID', async () => {
    const phone = collection()('phone')
    expect(await phone.read('missing')).toEqual({ kind: 'incomplete' })
    expect(await phone.replace('missing', 'A')).toEqual({ kind: 'rejected' })
    expect(await phone.enumerate()).toEqual({ kind: 'ok', value: [] })
  })
}

describe('in-memory sync', () => {
  syncContract(memorySyncCollection)

  it('injects one-off failures and can lose the response to a successful write', async () => {
    const connect = memorySyncCollection()
    const phone = connect('phone')
    phone.enumerate.mockResolvedValueOnce({ kind: 'unavailable' })
    expect(await phone.enumerate()).toEqual({ kind: 'unavailable' })
    const target = written(await phone.create('history', 'A'))
    phone.read.mockResolvedValueOnce({ kind: 'incomplete' })
    expect(await phone.read(target.id)).toEqual({ kind: 'incomplete' })

    const provider = connect('phone')
    phone.replace.mockImplementationOnce(async (id, contents) => {
      written(await provider.replace(id, contents))
      return { kind: 'uncertain' }
    })
    expect(await phone.replace(target.id, 'AB')).toEqual({ kind: 'uncertain' })
    expect(await phone.read(target.id)).toMatchObject({ kind: 'ok', value: { contents: 'AB' } })
  })
})
