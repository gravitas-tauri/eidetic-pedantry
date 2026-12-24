import { reduceEvents, type Event } from '../events'
import { formKey, generateInflectedForms, languagePack, resolveGrammar } from '../grammar'
import { matchesWord, type Lexeme } from '../lexicon'
import { canonical } from '../log'
import type { Note } from '../model'
import { formChoices } from '../model/formCard'
import type { FormWrite, SavedLexeme } from '../ports/LexiconStore'
import type { Scheduler } from '../scheduler'
import { nextTimestamp } from './index'

export function canGenerate(language: string, note: Note, word: Lexeme) {
  const pack = languagePack(language)
  const input = pack?.clean(note.targetText, note.grammar)
  return !!pack && input?.kind === 'word' && matchesWord(word, pack, input)
    && !resolveGrammar(pack.fields, note.grammar, word).conflicts.size
}

/** Rebuild the questions under the write lock. Never trust prompts supplied by the UI. */
export function formEvents(history: Event[], scheduler: Scheduler, change: FormWrite, saved?: SavedLexeme) {
  const { changes, now, expected } = change
  if (!changes.length || canonical(change.saved ?? null) !== canonical(saved ?? null)) return
  const { notes, links, cards, decks } = reduceEvents(history, scheduler)
  const note = notes.find(item => item.id === change.note.id)
  if (!note || canonical(note) !== canonical(change.note)) return
  const link = links.get(note.id)
  const language = decks.find(deck => deck.id === note.deckId)?.targetLanguageCode
  const { lexemeId } = change
  if (!language || link?.id !== change.linkId || link.type !== 'noteLinked' || link.lexemeId !== lexemeId) return
  const choices = formChoices(cards, note.id, lexemeId)
  if (canonical(choices) !== canonical(expected)) return
  const existing = new Map(choices.map(choice => [choice.key, choice]))
  const forms = generateInflectedForms({ language, lexemeId, link, saved })
  const results = forms.status === 'ready' ? forms.results : []
  const available = new Map(results.map(form => [formKey(form), form]))
  const allowed = saved && canGenerate(language, note, saved.lexeme)
  const timestamp = nextTimestamp(history, changes[0]!.eventId, now)
  const additions: Event[] = []
  const keys = new Set<string>()
  for (const { key, requested, eventId, cardId } of changes) {
    if (keys.has(key)) return
    keys.add(key)
    const previous = existing.get(key)
    if ((previous?.requested ?? false) === requested) return
    const base = { id: eventId, schemaVersion: 2 as const, timestamp, reportedAt: now, parentIds: [] }
    if (previous) {
      additions.push({ ...base, type: 'formChoiceChanged', cardId: previous.id, requested })
    } else {
      const result = available.get(key)
      if (!allowed || result?.status !== 'available' || !cardId) return
      const { kind, features, prompt, answers } = result
      additions.push({ ...base, type: 'cardAdded', card: { id: cardId, noteId: note.id,
        schemaVersion: 2, type: kind, form: { lexemeId, features, prompt, answers } } })
    }
  }
  reduceEvents([...history, ...additions], scheduler)
  return additions
}
