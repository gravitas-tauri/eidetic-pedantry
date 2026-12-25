import 'fake-indexeddb/auto'
import { expect, it } from 'vitest'
import { defaultPractice } from '../src/core/selection/practice'
import { createIndexedDbStorage } from '../src/infra/storage/indexeddb'
import { createFsrsScheduler } from '../src/infra/scheduler/fsrs'
import { changeCardVisibility, generateForStart, loadPractice, loadStudySnapshot, previewPractice } from '../src/modules/study'
import { makeDeckEvent, makeLexeme, makeNoteEvents } from './fixtures'

it('plans available forms offline, rolls back a failed batch and reuses each note’s cards across concurrent starts', async () => {
  const scheduler = createFsrsScheduler()
  const storage = await createIndexedDbStorage(scheduler, 'filtered-generation')
  const timestamp = '2026-02-02T00:00:00.000Z'
  let counter = 0
  const services = { storage, scheduler, clock: { now: () => timestamp }, ids: { generate: () => 'study' + ++counter } }
  const practice = defaultPractice()
  practice.tags = ['travel']
  practice.decks = ['default', 'other']
  practice.objectives = ['conjugation']
  practice.tenses = ['pres']
  const word = makeLexeme({ lemma: 'aller', pos: 'verb', forms: { 'ind.pres.1.sg': ['vais'] } })
  try {
    await storage.appendEvents([makeDeckEvent(), makeDeckEvent({ id: 'other', name: 'Other' }, 'other')])
    for (const id of ['default', 'other', 'unlinked']) {
      const [note] = makeNoteEvents({ note: { id, targetText: 'aller', tags: ['travel'], deckId: id === 'other' ? id : 'default' }, noteEventId: id + 'note' })
      await storage.appendEvent(note)
      if (id !== 'unlinked') await storage.appendEvent({ type: 'noteLinked', id: id + 'link', noteId: id,
        lexemeId: word.id, timestamp, schemaVersion: 1, via: 'import', side: 'target' })
    }
    await storage.lexiconStore.saveLexeme({ lexeme: word, version: '2026-01-01', inLexicon: true })
    const before = await storage.readEvents()
    const preview = previewPractice(await loadPractice(services), practice, timestamp)
    expect(preview.missing.map(item => item.form.answers)).toEqual([['vais'], ['vais']])
    expect(preview.cards).toEqual([])
    expect(await storage.readEvents()).toEqual(before)
    await expect(generateForStart({ ...services, ids: { generate: () => 'duplicate' } }, practice)).rejects.toThrow()
    expect(await storage.readEvents()).toEqual(before)
    await Promise.all([generateForStart(services, practice), generateForStart(services, practice)])
    const generated = await storage.readEvents()
    const cards = (await loadStudySnapshot(services, practice)).cards
    expect(cards.map(item => item.card.noteId).sort()).toEqual(['default', 'other'])
    expect((await loadStudySnapshot(services, { ...defaultPractice(), review: true })).cards).toEqual([])
    expect(generated.slice(before.length).map(event => event.type)).toEqual(['cardAdded', 'cardAdded'])
    const first = cards[0]!.card.id
    await changeCardVisibility(first, 'suspend', services)
    await generateForStart(services, practice)
    expect(await storage.readEvents()).toEqual(generated)
    expect((await loadStudySnapshot(services, practice)).cards).toEqual(cards.slice(1))
    await changeCardVisibility(first, 'resume', services)
    expect((await loadStudySnapshot(services, practice)).cards).toEqual(cards)
  } finally {
    storage.close()
  }
})
