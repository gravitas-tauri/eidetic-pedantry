import { formTypes, type InflectedFormSelection } from '../grammar'
import { validLexemeId } from '../lexicon'
import type { Card, FormQuestion } from './index'

function nonempty(value: unknown): value is string {
  return typeof value === 'string' && !!value.trim()
}

export function validFormCard(card: { type?: unknown, form?: unknown }) {
  // Older backups may contain reserved types without a generated question.
  if (!('form' in card)) return ['recognition', 'production', 'cloze', 'gender', 'conjugation', 'declension', 'listening'].includes(card.type as string)
  if (!formTypes.includes(card.type as InflectedFormSelection['kind'])) return false
  if (!card.form || typeof card.form !== 'object' || Object.keys(card.form).length !== 4) return false
  const { lexemeId, features, prompt, answers } = card.form as FormQuestion
  return validLexemeId(lexemeId) && nonempty(features) && nonempty(prompt) &&
    Array.isArray(answers) && answers.length > 0 && answers.every(nonempty) && new Set(answers).size === answers.length
}

export interface FormChoice {
  key: string
  id: string
  requested: boolean
  question: FormQuestion
}

export function formChoices(cards: readonly Card[], noteId: string, lexemeId: string): FormChoice[] {
  return cards.flatMap(card => {
    if (card.noteId !== noteId || card.form?.lexemeId !== lexemeId) return []
    return [{ key: card.type + ':' + card.form.features, id: card.id, requested: !!card.requested, question: card.form }]
  })
}
