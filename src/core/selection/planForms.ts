import { formKey, generateInflectedForms, languagePack, resolveGrammar } from '../grammar'
import type { Card, FormQuestion, Note } from '../model'
import type { SavedLexeme } from '../ports/LexiconStore'
import { defaultPreferences, validPreferences } from '../preferences'
import type { Settings } from '../storage'
import { matchesWord, type Lexeme } from '../lexicon'
import { requested, type Practice, type selectPractice } from './practice'

function canGenerate(language: string, note: Note, word: Lexeme) {
  const pack = languagePack(language)
  const input = pack?.clean(note.targetText, note.grammar)
  return !!pack && input?.kind === 'word' && matchesWord(word, pack, input)
    && !resolveGrammar(pack.fields, note.grammar, word).conflicts.size
}

type Candidate = Pick<Card, 'noteId' | 'type'> & { form: FormQuestion }

export function planForms(library: Parameters<typeof selectPractice>[0], selection: ReturnType<typeof selectPractice>,
  practice: Practice, copies: readonly SavedLexeme[], settings: Settings) {
  const missing: Candidate[] = []
  if (practice.review || !selection.selected.length) return { cards: selection.cards, missing }
  const preferences = validPreferences(settings.preferences) ? settings.preferences : defaultPreferences()
  const words = new Map(copies.map(copy => [copy.lexeme.id, copy]))
  const languages = new Map(library.decks.map(deck => [deck.id, deck.targetLanguageCode]))
  const applicable = new Map<string, Card>()
  const existing = new Map<string, Card>()
  for (const card of selection.cards) {
    if (card.form) existing.set(JSON.stringify([card.noteId, card.type + ':' + card.form.features]), card)
  }
  for (const note of selection.notes) {
    const language = languages.get(note.deckId)
    const link = library.links.get(note.id)
    if (!language || link?.type !== 'noteLinked' || !preferences.activeLanguages.includes(language)) continue
    const lexemeId = link.lexemeId
    const saved = words.get(lexemeId)
    if (!saved) continue
    const canGenerateWording = canGenerate(language, note, saved.lexeme)
    const forms = generateInflectedForms({ language, lexemeId, link, saved })
    if (forms.status !== 'ready') continue
    for (const result of forms.results) {
      const card = existing.get(JSON.stringify([note.id, formKey(result)]))
      if (card && result.status !== 'unsupported') {
        applicable.set(card.id, canGenerateWording && result.status === 'available'
          ? { ...card, form: { lexemeId, features: result.features, prompt: result.prompt, answers: result.answers } }
          : card)
        continue
      }
      if (!canGenerateWording || result.status !== 'available' || !preferences.enabledCardTypes.includes(result.kind)) continue
      const { kind, features, prompt, answers } = result
      const candidate = { noteId: note.id, type: kind, form: { lexemeId, features, prompt, answers } }
      if (!requested(candidate, practice, languagePack(language))) continue
      missing.push(candidate)
    }
  }
  // Restored cards can retain a usable prompt without a dictionary copy.
  const cards = selection.cards.flatMap(card => {
    if (!card.form || !words.has(card.form.lexemeId)) return card
    return applicable.get(card.id) ?? []
  })
  return { cards, missing }
}
