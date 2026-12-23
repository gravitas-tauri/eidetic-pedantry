import 'fake-indexeddb/auto'
import { expect, it, vi } from 'vitest'
import { makeDeckEvent, makeLexeme, makeNote } from './fixtures'
import { expectationOf, StaleRestoreError } from '../src/core/restore'
import { readJsonBackup, writeJsonBackup } from '../src/infra/importExport/json'
import { createIndexedDbStorage, purgeIndexedDbStorage } from '../src/infra/storage/indexeddb'
import { createFsrsScheduler } from '../src/infra/scheduler/fsrs'
import { fetchLexicon } from '../src/infra/lexicon/fetchLexicon'
import { refreshLexicon } from '../src/modules/lexicon'
import { prepareBackup } from '../src/modules/backup'
import { checkBackup } from '../src/modules/restore'

const scheduler = createFsrsScheduler()
const timestamp = '2026-10-01T12:00:00.000Z'
const saved = { lexeme: makeLexeme(), version: '2026-10-01', inLexicon: false }

it('round-trips links offline, purges both stores and protects a concurrent refresh', async () => {
  const name = 'saved-backup'
  const source = await createIndexedDbStorage(scheduler, name)
  const note = makeNote({ targetText: 'oasis' })
  const base = { timestamp, schemaVersion: 1 as const }
  await source.appendEvents([makeDeckEvent(),
    { ...base, id: '1', type: 'noteAdded', note },
    { ...base, id: '2', type: 'noteLinked', noteId: note.id, side: 'target', via: 'person', lexemeId: saved.lexeme.id },
  ])
  await source.lexiconStore.saveLexeme(saved)
  expect(await source.lexiconStore.saveCheck(note.id, {
    version: saved.version, cleanedText: { kind: 'word', lemma: 'oasis', hints: {} }, candidateIds: [],
  })).toBe(true)
  const result = await prepareBackup({ scheduler, storage: source, clock: { now: () => timestamp } },
    { read: readJsonBackup, write: writeJsonBackup })
  const backup = readJsonBackup(new TextDecoder().decode(result!.file.bytes))
  source.close()
  await purgeIndexedDbStorage(() => {}, name)
  const storage = await createIndexedDbStorage(scheduler, name)
  async function preview() {
    const check = await checkBackup({ scheduler, storage }, backup, new AbortController().signal)
    if (!check?.ok) throw new Error('Invalid backup')
    return check.plan
  }
  try {
    expect(await storage.lexiconStore.savedLexemes()).toEqual([])
    expect(await storage.lexiconStore.checks()).toEqual(new Map())
    await storage.restoreBackup(backup, expectationOf(await preview()))
    expect((await storage.readLibrary()).links.get(note.id)).toMatchObject({ lexemeId: saved.lexeme.id })
    expect(await storage.lexiconStore.savedLexemes()).toEqual([saved])
    expect(await storage.lexiconStore.checks()).toEqual(new Map())
    if (backup.version !== 2) throw new Error('Expected v2')
    const fetch = vi.fn<typeof globalThis.fetch>()
      .mockResolvedValueOnce(Response.json({
        language: 'fr', version: timestamp, sourceDate: saved.version, contentHash: 'sha256:' + 'b'.repeat(64),
        licence: 'test', source: 'test', counts: { noun: 1, verb: 0, adj: 0 }, files: { oa: 120 }, split: [],
      }))
      .mockResolvedValueOnce(Response.json([saved.lexeme]))
    const lexicon = fetchLexicon({ baseUrl: '/', online: () => true, fetch, reportError: vi.fn() })
    const before = await storage.readEvents()
    expect(await refreshLexicon('fr', timestamp, [note], lexicon, storage.lexiconStore)).toMatchObject({ complete: true })
    expect(await storage.lexiconStore.savedLexemes()).toEqual([{ ...saved, version: timestamp, inLexicon: true }])
    expect((await storage.lexiconStore.checks()).get(note.id)?.version).toBe(timestamp)
    expect(await storage.readEvents()).toEqual(before)
    expect((await preview()).savedLexemes).toEqual([])
    backup.savedLexemes![0]!.version = '2026-11-01'
    await storage.restoreBackup(backup, expectationOf(await preview()))
    expect(await storage.lexiconStore.savedLexemes()).toEqual([{ ...saved, version: '2026-11-01' }])
    backup.savedLexemes![0]!.version = '2026-11-02'
    const plan = await preview()
    expect(plan.events).toEqual([])
    expect(plan.savedLexemes).toHaveLength(1)
    const newer = { ...saved, version: '2026-11-02T00:00:00.000Z' }
    await storage.lexiconStore.saveLexeme(newer)
    await expect(storage.restoreBackup(backup, expectationOf(plan))).rejects.toThrow(StaleRestoreError)
    expect((await preview()).savedLexemes).toEqual([])
    expect(await storage.lexiconStore.savedLexemes()).toEqual([newer])
  } finally {
    storage.close()
  }
})

it('accepts earlier v2 files and rejects duplicate or malformed saved copies', () => {
  const file = { version: 2, settingsHistory: { version: 1, records: [] }, events: [], settings: {} }
  expect(readJsonBackup(JSON.stringify(file))).toEqual(file)
  for (const savedLexemes of [[saved, saved], [{ ...saved, inLexicon: 1 }], [{ ...saved, lexeme: {} }]]) {
    expect(() => readJsonBackup(JSON.stringify({ ...file, savedLexemes }))).toThrow(/savedLexemes/)
  }
})

it('round-trips both lexicon version formats and rejects invalid calendar dates and noncanonical times', () => {
  const other = { ...saved, lexeme: makeLexeme({ lemma: 'livre' }), version: timestamp }
  const copies = [saved, other]
  expect(readJsonBackup(writeJsonBackup([], {}, { version: 1, records: [] }, copies)))
    .toMatchObject({ savedLexemes: copies })
  for (const version of ['2026-02-29', '2026-10-01T00:00:00Z', '2026-10-01T24:00:00.000Z', '2026-10-01T120000.000Z']) {
    expect(() => readJsonBackup(writeJsonBackup([], {}, { version: 1, records: [] }, [{ ...saved, version }])))
      .toThrow(/savedLexemes.*version/)
  }
})
