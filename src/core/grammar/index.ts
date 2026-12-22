import type { LanguagePack, NoteGrammar, TargetContent } from './LanguagePack'
import { german } from './de'
import { french } from './fr'

export type * from './LanguagePack'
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
  const extracted = languagePack(code)?.extract(targetText) ?? { targetText }
  if (!explicit) return extracted
  return { targetText: extracted.targetText, grammar: { ...extracted.grammar, ...explicit } }
}

export function validGrammar(value: unknown, code?: string): value is NoteGrammar {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false
  const entries = Object.entries(value)
  return entries.length > 0 && packs.some(pack => (!code || pack.code === code) &&
    entries.every(([key, choice]) => typeof choice === 'string' &&
      pack.fields.some(field => field.key === key && Object.prototype.hasOwnProperty.call(field.choices, choice))))
}

export function sameGrammar(a?: NoteGrammar, b?: NoteGrammar): boolean {
  return Object.keys(a ?? {}).length === Object.keys(b ?? {}).length &&
    Object.entries(a ?? {}).every(([key, value]) => b?.[key as keyof NoteGrammar] === value)
}
