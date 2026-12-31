import { vi } from 'vitest'
import type { Sync, SyncCopy } from '../src/core/ports/Sync'

/** One account per collection. Override individual calls to simulate provider faults. */
export function memorySyncCollection() {
  const copies = new Map<string, { copy: SyncCopy; contents: string }>()
  let revision = 0

  return function connect(owner: string) {
    return {
      enumerate: vi.fn<Sync['enumerate']>(async () => ({
        kind: 'ok',
        value: Array.from(copies.values(), ({ copy }) => ({ ...copy })),
      })),
      read: vi.fn<Sync['read']>(async (id) => {
        const entry = copies.get(id)
        if (!entry) return { kind: 'incomplete' }
        return { kind: 'ok', value: { ...entry.copy, contents: entry.contents } }
      }),
      create: vi.fn<Sync['create']>(async (name, contents) => {
        const id = `copy-${copies.size + 1}`
        const copy = { id, owner, name, revision: String(++revision) }
        copies.set(id, { copy, contents })
        return { kind: 'ok', value: { ...copy } }
      }),
      replace: vi.fn<Sync['replace']>(async (id, contents) => {
        const entry = copies.get(id)
        if (entry?.copy.owner !== owner) return { kind: 'rejected' }
        const copy = { ...entry.copy, revision: String(++revision) }
        copies.set(id, { copy, contents })
        return { kind: 'ok', value: { ...copy } }
      }),
    } satisfies Sync
  }
}
