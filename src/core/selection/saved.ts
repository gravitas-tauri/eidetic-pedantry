import { classes, deckReview, defaultPractice, objectives, type Practice } from './practice'

export interface Selection {
  name: string
  practice: Practice
}

export interface Preferences {
  repeatProblem?: 'read' | 'write' | 'import'
  last?: Selection
  saved: Selection[]
}

export interface FilterStore {
  update?(change: (data: Preferences) => Preferences): Promise<Preferences>
  read(): Preferences
  write(data: Preferences): void
}

export function normalise(input: Practice): Practice {
  const result = defaultPractice()
  if (input.review !== undefined && typeof input.review !== 'boolean') throw new Error('Invalid review mode')
  result.review = !!input.review
  for (const field of Object.keys(defaultPractice()) as Exclude<keyof Practice, 'review' | 'wordTypes'>[]) {
    if (!Array.isArray(input[field]) || !input[field].every(value => typeof value === 'string')) throw new Error('Invalid filter')
    Object.assign(result, { [field]: [...new Set(input[field])].sort() })
  }
  if (input.wordTypes !== undefined) {
    if (!Array.isArray(input.wordTypes) || input.wordTypes.some(value =>
      typeof value !== 'string' || !Object.prototype.hasOwnProperty.call(classes, value))) throw new Error('Invalid word type')
    if (input.wordTypes.length) result.wordTypes = [...new Set(input.wordTypes)].sort()
  }
  if (!result.objectives.length || result.objectives.some(item => !Object.keys(objectives).includes(item))) throw new Error('Invalid objective')
  // Keep legacy nominative restrictions distinct from unrestricted filters during replay.
  if (!result.objectives.includes('declension')) result.cases = []
  if (!result.objectives.includes('conjugation')) result.tenses = []
  if (!result.objectives.includes('agreement')) {
    result.adjectiveCases = []
    result.strengths = []
  }
  if (result.review) return deckReview(result.decks)
  return result
}

export function validFilter(value: unknown): value is Selection {
  if (!value || typeof value !== 'object' || Object.keys(value).length !== 2) return false
  const item = value as Selection
  try {
    return typeof item.name === 'string' && !!item.name.trim() &&
      Object.keys(item.practice).every(key => key === 'review' || key === 'wordTypes' || Object.prototype.hasOwnProperty.call(defaultPractice(), key)) &&
      normalise(item.practice).objectives.length > 0
  } catch {
    return false
  }
}

export function criteriaKey(practice: Practice) {
  // Review decks is a shortcut to the same two note directions.
  const normal = normalise(practice)
  return JSON.stringify({ ...normal, objectives: normal.objectives.sort(), review: false })
}

export function same(a: Practice, b: Practice) {
  return criteriaKey(a) === criteriaKey(b)
}
