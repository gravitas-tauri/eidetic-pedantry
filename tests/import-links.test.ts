import 'fake-indexeddb/auto'
import { afterEach, expect, it, vi } from 'vitest'
import { makeCaptureInput, makeLexeme } from './fixtures'
import { createIndexedDbStorage } from '../src/infra/storage/indexeddb'
import { createMemoryStorage } from '../src/infra/storage/memory'
import { createFsrsScheduler } from '../src/infra/scheduler/fsrs'
import { addNotes } from '../src/modules/capture'
import { checkImport } from '../src/modules/note-import/linking'
import { planImport } from '../src/modules/note-import'

afterEach(() => vi.restoreAllMocks())

const travel = { kind: 'new', name: 'Travel' } as const

async function batch() {
  const lexeme = makeLexeme()
  const plan = planImport(['oasis', 'livre', 'absent'].map((targetText, number) => ({
    number, targetText, meaning: 'meaning', tags: [],
  })), [], null)
  const choices = [[lexeme], [makeLexeme({ lemma: 'livre' }), makeLexeme({ lemma: 'livre', gender: 'm' })], []]
  const preview = await checkImport(plan, 'fr', {
    manifest: vi.fn(), currentManifest: vi.fn(), lexeme: vi.fn(),
    candidates: async () => ({ kind: 'ok', version: '2026-10-01', value: choices.shift()! }),
  }, new AbortController().signal)
  if (typeof preview === 'string') throw new Error(preview)
  expect(preview).toMatchObject({ linked: 1, several: 1, none: 1 })
  return plan.notes.map(row => ({ ...makeCaptureInput({ targetText: row.targetText }), check: preview.checks.get(row.number) }))
}

function services() {
  let id = 0
  return {
    scheduler: createFsrsScheduler(), clock: { now: () => '2026-01-01T12:00:00.000Z' },
    ids: { generate: () => String(++id) },
  }
}

it('rolls back the entire import on the final lexeme write and retains choices offline after retry', async () => {
  const deps = services()
  const name = 'import-links'
  const storage = await createIndexedDbStorage(deps.scheduler, name)
  const inputs = await batch()
  const put = IDBObjectStore.prototype.put
  const spy = vi.spyOn(IDBObjectStore.prototype, 'put').mockImplementation(function (this: IDBObjectStore, ...args) {
    const request = put.apply(this, args)
    if (this.name === 'savedLexemes') this.transaction.abort()
    return request
  })
  await expect(addNotes(inputs, { ...deps, storage }, travel)).rejects.toThrow()
  spy.mockRestore()
  expect(await storage.readEvents()).toEqual([])
  expect(await storage.lexiconStore.savedLexemes()).toEqual([])
  expect((await storage.lexiconStore.checks()).size).toBe(0)
  await addNotes(inputs, { ...deps, storage }, travel)
  storage.close()
  const reopened = await createIndexedDbStorage(deps.scheduler, name)
  const { notes, links, cards } = await reopened.readLibrary()
  expect(cards).toHaveLength(3)
  expect(links.size).toBe(1)
  expect(links.get(notes[0]!.id)).toMatchObject({ via: 'import', lexemeId: makeLexeme().id })
  const checks = await reopened.lexiconStore.checks()
  expect(checks.get(notes[1]!.id)?.candidates).toHaveLength(2)
  expect(checks.get(notes[2]!.id)?.candidates).toEqual([])
  expect(await reopened.lexiconStore.savedLexemes()).toHaveLength(1)
  reopened.close()
})

it('stages memory checks and events before publishing either', async () => {
  const deps = services()
  const storage = createMemoryStorage(deps.scheduler)
  const inputs = await batch()
  Object.assign(inputs[2]!.check!, { invalid: () => {} })
  await expect(addNotes(inputs, { ...deps, storage }, travel)).rejects.toThrow()
  expect(await storage.readEvents()).toEqual([])
  expect(storage.readImportLexicon()).toEqual({ saved: new Map(), checks: new Map() })
})

it('saves the compatible second candidate while retaining the original offline order', async () => {
  const deps = services()
  const storage = createMemoryStorage(deps.scheduler)
  const noun = makeLexeme({ id: 'fr:livre:noun:m', lemma: 'livre', gender: 'm' })
  const verb = makeLexeme({ id: 'fr:livre:verb', lemma: 'livre', pos: 'verb', gender: undefined })
  const input = makeCaptureInput({ targetText: 'livre', grammar: { pos: 'noun' } })
  const plan = planImport([{ number: 2, targetText: 'livre', meaning: 'book', grammar: input.grammar, tags: [] }], [], null)
  const result = await checkImport(plan, 'fr', {
    manifest: vi.fn(), currentManifest: vi.fn(), lexeme: vi.fn(),
    candidates: async () => ({ kind: 'ok', version: '2026-10-01', value: [verb, noun] }),
  }, new AbortController().signal)
  if (typeof result === 'string') throw new Error(result)
  await addNotes([{ ...input, check: result.checks.get(2) }], { ...deps, storage }, travel)
  const { notes, links } = await storage.readLibrary()
  expect(links.get(notes[0]!.id)).toMatchObject({ lexemeId: noun.id })
  expect(storage.readImportLexicon().checks.get(notes[0]!.id)?.candidateIds).toEqual([verb.id, noun.id])
})
