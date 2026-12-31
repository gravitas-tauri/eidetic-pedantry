import { formKey, generateInflectedForms, languagePack } from '../grammar'
import type { Card, FormQuestion } from '../model'
import type { SavedLexeme } from '../ports/LexiconStore'
import { requested, type Practice, type selectPractice } from './practice'

type Candidate = Pick<Card, 'noteId' | 'type'> & { form?: FormQuestion }

export function planForms(library: Parameters<typeof selectPractice>[0], selection: ReturnType<typeof selectPractice>,
  practice: Practice, copies: readonly SavedLexeme[]) {
  const missing: Candidate[] = []
  const directions = ['recognition', 'production'] as const
  const stored = new Set(library.cards.filter(card => !card.form).map(card => card.type + ':' + card.noteId))
  for (const note of selection.notes) {
    for (const type of directions) {
      if ((practice.review || practice.objectives.includes(type)) && !stored.has(type + ':' + note.id)) {
        missing.push({ noteId: note.id, type })
      }
    }
  }
  if (practice.review || practice.objectives.every(kind => kind === 'recognition' || kind === 'production')) return { cards: selection.cards, missing }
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
    if (!language || link?.type !== 'noteLinked') continue
    const lexemeId = link.lexemeId
    const saved = words.get(lexemeId)
    if (!saved) continue
    const canGenerateWording = selection.decisions.get(note.id)?.kind === 'linked'
    const forms = generateInflectedForms({ language, lexemeId, link, saved })
    if (forms.status !== 'ready') continue
    for (const result of forms.results) {
      const card = existing.get(JSON.stringify([note.id, formKey(result)]))
      if (card && result.status !== 'unsupported') {
        if (card.type === 'article' && result.status !== 'available') continue
        applicable.set(card.id, canGenerateWording && result.status === 'available'
          ? { ...card, form: { lexemeId, features: result.features, prompt: result.prompt, answers: result.answers } }
          : card)
        continue
      }
      if (!canGenerateWording || result.status !== 'available') continue
      const { kind, features, prompt, answers } = result
      const candidate = { noteId: note.id, type: kind, form: { lexemeId, features, prompt, answers } }
      if (!requested(candidate, practice, languagePack(language))) continue
      missing.push(candidate)
    }
  }
  // Restored cards can retain a usable prompt without a dictionary copy.
  const cards = selection.cards.flatMap(card => {
    if (!card.form) return card
    if (!words.has(card.form.lexemeId)) return card.type === 'article' ? [] : card
    return applicable.get(card.id) ?? []
  })
  return { cards, missing }
}
