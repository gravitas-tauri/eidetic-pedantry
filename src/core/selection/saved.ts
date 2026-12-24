import { defaultPractice, objectives, type Practice } from './practice'

export interface Selection {
  name: string
  practice: Practice
}

export interface Preferences {
  last?: Selection
  saved: Selection[]
}

export interface FilterStore {
  read(): Preferences
  write(data: Preferences): void
}

export function normalise(input: Practice): Practice {
  const result = defaultPractice()
  if (input.review !== undefined && typeof input.review !== 'boolean') throw new Error('Invalid review mode')
  result.review = !!input.review
  for (const field of Object.keys(defaultPractice()) as Exclude<keyof Practice, 'review'>[]) {
    if (!Array.isArray(input[field]) || !input[field].every(value => typeof value === 'string')) throw new Error('Invalid filter')
    Object.assign(result, { [field]: [...input[field]].sort() })
  }
  if (!result.objectives.length || result.objectives.some(item => !Object.keys(objectives).includes(item))) throw new Error('Invalid objective')
  if (!result.objectives.includes('declension')) result.cases = []
  if (!result.objectives.includes('conjugation')) result.tenses = []
  if (!result.objectives.includes('agreement')) {
    result.adjectiveCases = []
    result.strengths = []
  }
  return result
}

export function same(a: Practice, b: Practice) {
  return JSON.stringify(normalise(a)) === JSON.stringify(normalise(b))
}
