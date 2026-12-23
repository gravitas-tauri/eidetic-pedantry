import type { LinkEvent } from '../events'
import type { Lexeme } from '../lexicon'
import type { SavedLexeme } from '../ports/LexiconStore'

export interface InflectedFormSelection {
  kind: 'article' | 'plural' | 'declension' | 'agreement' | 'conjugation'
  /** Pack feature key, e.g. ind.pres.1.pl or reflexive.ind.pres.1.pl. */
  features: string
}

type Gap = 'Missing form' | 'Missing past participle' | 'Auxiliary verb unclear'
  | 'Initial sound unclear' | 'Gender unclear' | 'Reflexive use unclear'

export type InflectedFormResult = InflectedFormSelection & (
  | { status: 'available'; prompt: string; answers: string[]; subject?: string }
  | { status: 'unavailable'; reason: Gap }
  | { status: 'unsupported' }
)

export interface InflectedFormRequest {
  language: string
  lexemeId: string
  link?: LinkEvent
  saved?: SavedLexeme
  /** Omit to inspect all applicable slots. */
  selections?: readonly InflectedFormSelection[]
}

export function distinct(values: readonly string[]) {
  return [...new Set(values.filter(value => value.trim()))]
}

export function question(kind: InflectedFormSelection['kind'], features: string, label: string,
  values: readonly string[] | undefined, subject?: string): InflectedFormResult {
  const answers = distinct(values ?? [])
  if (!answers.length) return { kind, features, status: 'unavailable', reason: 'Missing form' }
  const prompt = subject ? label + ' · ' + subject + (subject.endsWith('’') ? '___' : ' ___') : label
  return { kind, features, status: 'available', prompt, answers, ...(subject && { subject }) }
}

export const persons = ['1.sg', '2.sg', '3.sg', '1.pl', '2.pl', '3.pl'] as const

export function compound(word: Lexeme, features: string, label: string, subject: string,
  auxiliary: string | undefined): InflectedFormResult {
  const participles = distinct(word.forms['ptcp.past'] ?? [])
  if (!auxiliary || !participles.length) {
    return { kind: 'conjugation', features, status: 'unavailable',
      reason: auxiliary ? 'Missing past participle' : 'Auxiliary verb unclear' }
  }
  return question('conjugation', features, label, participles.map(value => auxiliary + ' ' + value), subject)
}

function key({ kind, features }: InflectedFormSelection) {
  return kind + ':' + features
}

export function selectInflectedForms(results: InflectedFormResult[], selections?: readonly InflectedFormSelection[]): InflectedFormResult[] {
  if (!selections) return results
  const pending = new Map(selections.map(selection => [key(selection), selection]))
  const selected = results.filter(form => pending.delete(key(form)))
  for (const { kind, features } of pending.values()) selected.push({ kind, features, status: 'unsupported' })
  return selected
}
