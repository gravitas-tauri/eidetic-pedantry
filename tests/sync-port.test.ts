import { describe, expect, it } from 'vitest'
import { memorySyncCollection } from './memory-sync'
import { syncContract, written } from './sync-contract'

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
