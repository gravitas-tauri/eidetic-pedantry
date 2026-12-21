import { languagePack, type LanguagePack, type NounClassField } from '../grammar'
import { nounFeatureKeys } from '../grammar/LanguagePack'
import { lexemeId, type Lexeme } from './lexeme'

export function nounClass(pack: LanguagePack) {
  return pack.fields.find((field): field is NounClassField => 'abbreviations' in field)
}

export function classOf(word: Lexeme) {
  if (word.pos !== 'noun') return
  const pack = languagePack(word.id.split(':', 1)[0]!)
  return pack && nounClass(pack)
}

/** A pack without noun classes uses the bare noun ID. */
function validQualifier(pack: LanguagePack, pos: string, value: unknown) {
  const field = pos === 'noun' && nounClass(pack)
  return field
    ? typeof value === 'string' && Object.prototype.hasOwnProperty.call(field.choices, value)
    : value === undefined
}

export function validIdentity(pack: LanguagePack, item: Record<string, unknown>) {
  const { lemma, pos } = item
  if (typeof lemma !== 'string' || !lemma || /[:\s]/u.test(lemma)) return false
  if (pos !== 'noun' && pos !== 'verb' && pos !== 'adj') return false
  const field = nounClass(pack)
  const qualifier = field && item[field.key]
  if (nounFeatureKeys.some(key => key !== field?.key && item[key] !== undefined)) return false
  if (qualifier !== undefined && typeof qualifier !== 'string') return false
  return validQualifier(pack, pos, qualifier) && item.id === lexemeId(pack.code, lemma, pos, qualifier)
}

export function validLexemeId(value: unknown): value is string {
  if (typeof value !== 'string') return false
  const match = /^([a-z]{2,3}):[^:\s]+:(verb|adj|noun)(?::([^:\s]+))?$/u.exec(value)
  if (!match) return false
  const pack = languagePack(match[1]!)
  return !!pack && validQualifier(pack, match[2]!, match[3])
}
