import { expect, it } from 'vitest'
import { languagePack, targetContent } from '../src/core/grammar'
import { automaticMatch, grammarDecision } from '../src/core/lexicon/decision'
import 'fake-indexeddb/auto'
import { createIndexedDbStorage } from '../src/infra/storage/indexeddb'
import { createMemoryStorage } from '../src/infra/storage/memory'
import { createFsrsScheduler } from '../src/infra/scheduler/fsrs'
import { makeNote, makeNoteEvents, makeDeckEvent, makeLexeme } from './fixtures'

it.each([
  ['fr', 'le maison', 'maison', 'f', false],
  ['fr', 'la maison', 'maison', 'f', true],
  ['fr', 'former (qn/qc)', 'former', 'm', false],
  ['de', 'die Schule', 'Schule', 'f', true],
  ['de', 'die Haus', 'Haus', 'n', false],
  ['de', 'die Häuser', 'Haus', 'n', true],
  ['de', 'ein Schule', 'Schule', 'f', false],
  ['de', 'ein Haus', 'Haus', 'n', true],
] as const)('checks %s %s against the only candidate', (language, text, lemma, gender, matches) => {
  const word = makeLexeme({ lemma, gender, forms: { pl: ['Häuser'] } })
  expect(automaticMatch(languagePack(language)!, text, undefined, [word]).kind).toBe(matches ? 'single' : 'conflict')
})

it.each(['jmdn. fragen', 'fragen (jmd)', 'jmdm etw geben', 'geben (etw.)'])('recognises %s', text => {
  expect(languagePack('de')!.clean(text)).toMatchObject({ kind: 'word', hints: { pos: 'verb' } })
})

it('rejects contradictory labels and saved hints', () => {
  expect(targetContent('fr', 'livre (m. f.)').error).toBeTruthy()
  expect(targetContent('de', 'Haus (n.)', { gender: 'f' }).error).toBeTruthy()
})

it.each(['indexed', 'memory'])('guards automatic links, removes hints and restores them on Undo in %s', async adapter => {
  const scheduler = createFsrsScheduler()
  const storage = adapter === 'memory' ? createMemoryStorage(scheduler) : await createIndexedDbStorage(scheduler, 'decisions')
  const store = storage.lexiconStore
  const word = makeLexeme()
  const now = '2027-01-01T00:00:00.000Z'
  const note = makeNote({ targetText: 'oasis', grammar: { gender: 'm' } })
  const check = { version: '2026-10-01', candidateIds: [word.id], candidates: [word],
    cleanedText: { kind: 'word', lemma: 'oasis', hints: { gender: 'm' } } } as const
  const entry = { ...check, candidateIds: [word.id], candidates: [word] }
  const base = { schemaVersion: 2, timestamp: now, reportedAt: now, parentIds: [], noteId: note.id } as const
  try {
    await storage.appendEvents([makeDeckEvent(), ...makeNoteEvents({ note })])
    const cards = await storage.readCards()
    expect(await store.saveCheck(note.id, entry)).toBe(true)
    expect(await store.linkBatch([{ note, check: entry, id: 'bad' }], now)).toBe(0)
    const clean = makeNote({ targetText: 'oasis' })
    const change = {
      event: { ...base, id: 'link', type: 'noteLinked', lexemeId: word.id, side: 'target', via: 'person' } as const,
      targetText: note.targetText, grammar: note.grammar, version: check.version,
      edit: { expected: note, note: clean, id: 'remove' },
    }
    const concurrent = { ...note, meaning: 'another meaning' }
    await storage.appendNoteEdit(note, concurrent, 'other-window', now)
    expect(await store.writeLink(change)).toBe(false)
    expect(await storage.readNotes()).toEqual([concurrent])
    await storage.appendNoteEdit(concurrent, note, 'restore-meaning', now)
    await expect(store.writeLink({ ...change, event: { ...change.event, id: 'remove' } })).rejects.toThrow()
    expect(await storage.readNotes()).toEqual([note])
    expect(await store.savedLexemes()).toEqual([])
    expect(await store.writeLink(change)).toBe(true)
    expect(await storage.readNotes()).toEqual([clean])
    expect((await store.checks()).get(note.id)).toEqual({ ...entry, cleanedText: { ...entry.cleanedText, hints: {} } })
    expect(await store.writeLink(change)).toBe(false)
    expect(await store.writeLink({
      event: { ...base, id: 'undo', type: 'noteUnlinked' }, targetText: note.targetText, expectedId: 'link',
      check: entry, edit: { expected: clean, note, id: 'restore' },
    })).toBe(true)
    expect(await storage.readNotes()).toEqual([note])
    expect((await storage.readLibrary()).links.get(note.id)?.type).toBe('noteUnlinked')
    expect((await store.checks()).get(note.id)).toEqual(entry)
    await storage.appendNoteEdit(note, clean, 'remove-again', now)
    const item = { note: clean, check: { ...entry, cleanedText: { ...entry.cleanedText, hints: {} } }, id: 'automatic' }
    expect((await storage.readLibrary()).links.size).toBe(0)
    await storage.appendEvent({ type: 'noteLinkDeclined', schemaVersion: 1, id: 'legacy', noteId: note.id, timestamp: '2028-01-01T00:00:00.000Z' })
    const translated = { ...clean, meaning: 'water' }
    await storage.appendNoteEdit(clean, translated, 'meaning', now)
    expect(await store.linkBatch([item], now)).toBe(0)
    await storage.appendNoteEdit(translated, { ...translated, targetText: 'Oasis' }, 'case', now)
    expect(await store.linkBatch([item], now)).toBe(0)
    await storage.appendNoteEdit({ ...translated, targetText: 'Oasis' }, translated, 'lower', now)
    expect(await store.linkBatch([item], now)).toBe(1)
    expect(await store.linkBatch([{ ...item, id: 'repeat' }], now)).toBe(0)
    expect(await storage.readCards()).toEqual(cards)
    expect((await storage.readLibrary()).links.get(note.id)).toMatchObject({ type: 'noteLinked', parentIds: ['legacy'] })
  } finally {
    if ('close' in storage) storage.close()
  }
})

it('reserves a compatible match for automatic linking and waits for full choices before review', () => {
  const pack = languagePack('fr')!
  const note = makeNote({ targetText: 'oasis' })
  const word = makeLexeme()
  const check = { version: '2026-10-01', candidateIds: [word.id], cleanedText: { kind: 'word' as const, lemma: 'oasis', hints: {} } }
  const decision = { id: 'clear', noteId: note.id, type: 'noteUnlinked', schemaVersion: 1, timestamp: '2026-01-01T00:00:00.000Z' } as const
  const full = { ...check, candidates: [word] }
  expect(grammarDecision(pack, note, undefined, undefined, full)).toMatchObject({ kind: 'automatic', review: false })
  expect(grammarDecision(pack, note, decision, undefined, check).review).toBe(false)
  expect(grammarDecision(pack, note, decision, undefined, full).review).toBe(true)
})

it('accepts independent verb hints unless an explicit property contradicts them', () => {
  expect(targetContent('fr', 'se perdre', { reflexive: 'yes' })).toEqual({ targetText: 'se perdre', grammar: { reflexive: 'yes' } })
  expect(targetContent('de', 'anfangen', { separable: 'yes' }).error).toBeUndefined()
  expect(targetContent('de', 'Haus (n.)', { separable: 'yes' }).error).toBe('Expected a verb')
})

it.each([['fr', 'livre (m. f.)', 'livre', 'm'], ['de', 'Haus (m. n.)', 'Haus', 'n']])(
  'keeps contradictory legacy labels for review in %s', (language, targetText, lemma, gender) => {
    const pack = languagePack(language)!
    const note = makeNote({ targetText })
    const word = makeLexeme({ lemma, gender })
    const cleanedText = pack.clean(targetText)
    if (cleanedText.kind !== 'word') throw new Error('Expected a word')
    expect(automaticMatch(pack, targetText, undefined, [word]).kind).toBe('conflict')
    expect(grammarDecision(pack, note, undefined, undefined, {
      version: '2026-01-01', cleanedText, candidateIds: [word.id], candidates: [word],
    })).toMatchObject({ kind: 'choice', review: true })
  },
)

it('uses legacy number and verb labels as automatic selection constraints', () => {
  const holidays = makeLexeme({ lemma: 'Ferien', tags: ['plural-only'] })
  expect(automaticMatch(languagePack('de')!, 'Ferien (sg.)', undefined, [holidays]).kind).toBe('conflict')
  const noun = makeLexeme({ lemma: 'tour' })
  expect(automaticMatch(languagePack('fr')!, 'tour (v.)', undefined, [noun]).kind).toBe('conflict')
})
