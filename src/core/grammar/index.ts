import { selectInflectedForms, type InflectedFormRequest } from './inflectedForms'
import type { LanguagePack, NoteGrammar, TargetContent } from './LanguagePack'
import { german } from './de'
import { mergeHints } from './importHints'
import { french } from './fr'

export type * from './LanguagePack'
export { grammarWarnings, resolveGrammar } from './resolveGrammar'
export { nounFeatureKeys } from './LanguagePack'

// Register each pack once. Capture, editing, import and lookup share this registry.
const packs: readonly LanguagePack[] = [french, german]

export function languagePack(code: string) {
  return packs.find(pack => pack.code === code)
}

export function lexiconLanguages() {
  return packs.map(pack => pack.code).sort()
}

export function cleaningRules(code: string) {
  return languagePack(code)?.clean
}

export function targetContent(code: string, text: string, explicit?: NoteGrammar): TargetContent {
  const targetText = text.trim()
  if (explicit?.literal) return { targetText, grammar: explicit }
  let error: string | undefined
  const extracted = languagePack(code)?.extract(targetText, reason => { error = reason }) ?? { targetText }
  const grammar = mergeHints(extracted.grammar, explicit)
  if (error || typeof grammar === 'string') return { targetText, error: error ?? String(grammar) }
  return Object.keys(grammar).length ? { targetText: extracted.targetText, grammar } : extracted
}

export function validGrammar(value: unknown, code?: string): value is NoteGrammar {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false
  const entries = Object.entries(value)
  return entries.length > 0 && packs.some(pack => (!code || pack.code === code) &&
    entries.every(([key, choice]) => typeof choice === 'string' &&
      (key === 'literal' && choice === 'yes' || pack.fields.some(field => field.key === key && Object.prototype.hasOwnProperty.call(field.choices, choice)))))
}

export function sameGrammar(a?: NoteGrammar, b?: NoteGrammar): boolean {
  return Object.keys(a ?? {}).length === Object.keys(b ?? {}).length &&
    Object.entries(a ?? {}).every(([key, value]) => b?.[key as keyof NoteGrammar] === value)
}

export { formTypes, formKey } from './inflectedForms'
export type { InflectedFormRequest, InflectedFormResult, InflectedFormSelection } from './inflectedForms'

export function generateInflectedForms({ language, lexemeId, link, saved, selections }: InflectedFormRequest) {
  if (link?.type !== 'noteLinked' || link.lexemeId !== lexemeId ||
    saved?.lexeme.id !== lexemeId || !lexemeId.startsWith(language + ':')) {
    return { status: 'linked-word-unavailable' } as const
  }
  const pack = languagePack(language)
  const results = pack?.inflectedForms(saved.lexeme) ?? []
  return {
    status: pack ? 'ready' : 'unsupported',
    lexemeId,
    results: selectInflectedForms(results, selections),
  } as const
}
export { compactHints, mergeHints } from './importHints'
