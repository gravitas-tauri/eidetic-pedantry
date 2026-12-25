import type { PartOfSpeech } from '../../lexicon'
import type { Conversion } from '../LanguagePack'

type Json = Record<string, unknown>
const isObject = (value: unknown): value is Json => typeof value === 'object' && value !== null && !Array.isArray(value)
export const objects = (value: unknown): Json[] => (Array.isArray(value) ? value.filter(isObject) : [])
export const strings = (value: unknown): string[] => (Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : [])

type Headword = { kind: 'headword'; record: Json; word: string; partOfSpeech: PartOfSpeech; senses: Json[] }

export function headword(record: unknown, mode?: 'noun-candidate'): Headword | Exclude<Conversion, { kind: 'kept' }> {
  if (!isObject(record)) return { kind: 'bad', reason: 'not an object' }
  if ('redirect' in record && !('word' in record)) return { kind: 'skipped', reason: 'not-an-entry' }
  if (record.lang_code !== 'de') return { kind: 'skipped', reason: 'other-language' }
  const { word, pos } = record
  if (typeof word !== 'string' || !word.trim()) return { kind: 'bad', reason: 'no word' }
  if (typeof pos !== 'string') return { kind: 'bad', reason: 'no part of speech' }
  if (pos !== 'noun' && pos !== 'verb' && pos !== 'adj') return { kind: 'skipped', reason: 'other-part-of-speech' }
  const senses = objects(record.senses)
  if (!(pos === 'noun' && mode === 'noun-candidate') && senses.length && senses.every((sense) => 'form_of' in sense || strings(sense.tags).includes('form-of'))) {
    return { kind: 'skipped', reason: 'inflected-form' }
  }
  if (objects(record.head_templates).some((head) => typeof head.name === 'string' && head.name.endsWith('past participle'))) {
    return { kind: 'skipped', reason: 'inflected-form' }
  }
  if (word.includes(':')) return { kind: 'skipped', reason: 'not-an-entry' }
  if (/\s/.test(word)) return { kind: 'skipped', reason: 'multi-word' }

  return { kind: 'headword', record, word, partOfSpeech: pos, senses }
}
