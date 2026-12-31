import { describe, expect, it } from 'vitest'
import { reduceEvents } from '../src/core/events'
import { selectPractice } from '../src/core/selection/practice'
import { validFilter } from '../src/core/selection/saved'
import { demoData } from '../src/demo/data'
import { readJsonBackup, writeJsonBackup } from '../src/infra/importExport/json'
import { createFsrsScheduler } from '../src/infra/scheduler/fsrs'

const now = new Date('2026-12-26T12:00:00.000Z')
const scheduler = createFsrsScheduler()

describe('demo data', () => {
  it('round-trips through the backup format', () => {
    const { events, lexemes } = demoData(now)
    const backup = readJsonBackup(writeJsonBackup(events, {}, undefined, lexemes))
    expect(backup.events).toEqual(events)
    expect(backup.version === 2 && backup.savedLexemes).toEqual(lexemes)
  })

  it('replays four distinct decks of twenty unique words with both directions', () => {
    const data = demoData(now)
    const state = reduceEvents(data.events, scheduler, { rejectReusedCardIds: true })
    expect(state.decks.map(deck => [deck.name, deck.targetLanguageCode, deck.baseLanguageCode])).toEqual([
      ['German verbs', 'de', 'en'], ['German travel', 'de', 'en'],
      ['French school', 'fr', 'de'], ['French travel', 'fr', 'en'],
    ])
    for (const deck of state.decks) {
      const notes = state.notes.filter(note => note.deckId === deck.id)
      expect(notes).toHaveLength(20)
      expect(new Set(notes.map(note => note.targetText)).size).toBe(20)
      for (const note of notes) {
        expect(state.cards.filter(card => card.noteId === note.id).map(card => card.type)).toEqual(expect.arrayContaining(['recognition', 'production']))
      }
    }
    const verbs = state.notes.filter(note => note.deckId === 'demo-verbs')
    const travel = state.notes.filter(note => note.deckId === 'demo-de-travel')
    expect(verbs.every(note => note.grammar?.pos === 'verb')).toBe(true)
    expect(verbs.some(note => travel.some(other => other.targetText === note.targetText))).toBe(false)
  })

  it('provides linked and selectable real grammar questions in the saved filters', () => {
    const { events, filters, last, lexemes } = demoData(now)
    const state = reduceEvents(events, scheduler)
    expect(filters.map(filter => filter.name)).toEqual(['Travel', 'School', 'Verbs'])
    expect(filters.every(validFilter)).toBe(true)
    expect(state.decks.find(deck => deck.id === 'demo-verbs')?.description).toBe('Everyday actions at home and at work.')
    expect(filters[2]?.practice.wordTypes).toEqual(['verb'])
    expect(last).toEqual(filters[1])
    const selected = filters.map(filter => selectPractice(state, filter.practice, lexemes).cards)
    expect(new Set(selected[0]!.map(card => card.type))).toEqual(new Set(['recognition', 'production', 'article', 'plural']))
    expect(new Set(selected[1]!.map(card => card.type))).toEqual(new Set(['recognition', 'production', 'agreement', 'conjugation']))
    expect(new Set(selected[2]!.map(card => card.type))).toEqual(new Set(['recognition', 'production', 'conjugation']))
    const forms = state.cards.filter(card => card.form)
    expect(forms.every(card => {
      const link = state.links.get(card.noteId)
      return link?.type === 'noteLinked' && link.lexemeId === card.form?.lexemeId
    })).toBe(true)
    expect(state.links.size).toBe(80)
    expect([...state.links.values()].every(link => link.type === 'noteLinked' && lexemes.some(copy => copy.lexeme.id === link.lexemeId))).toBe(true)
    expect(forms.find(card => card.noteId === 'demo-school-12' && card.form?.features === 'ind.pc.1.sg')?.form?.answers).toEqual(['ai parlé'])
    expect(forms.find(card => card.noteId === 'demo-school-17' && card.form?.features === 'f.pl')?.form?.answers).toEqual(['petites'])
    expect(forms.find(card => card.noteId === 'demo-de-travel-1' && card.form?.features === 'pl')?.form?.answers).toEqual(['Bahnhöfe'])
  })

  it('spreads reviews across fourteen days and derives independent schedules', () => {
    const { events } = demoData(now)
    const state = reduceEvents(events, scheduler)
    expect(state.reviews).toHaveLength(80)
    const days = new Set(state.reviews.map(review => Math.ceil((now.getTime() - Date.parse(review.timestamp)) / 86400000)))
    expect([...days].sort((a, b) => a - b)).toEqual(Array.from({ length: 14 }, (_, i) => i + 1))
    for (const review of state.reviews) {
      const card = state.cards.find(item => item.id === review.cardId)!
      expect(card.schedulingState).not.toEqual(scheduler.initialState(events.find(event => event.type === 'cardAdded' && event.card.id === card.id)!.timestamp))
      const sibling = state.cards.find(item => item.noteId === card.noteId && item.type === 'production')!
      expect(sibling.schedulingState).toEqual(scheduler.initialState(events.find(event => event.type === 'cardAdded' && event.card.id === sibling.id)!.timestamp))
    }
    expect(demoData(now)).toEqual(demoData(now))
  })
})