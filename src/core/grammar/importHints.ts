import type { LanguagePack, NoteGrammar } from './LanguagePack'

export function mergeHints(a: NoteGrammar = {}, b: NoteGrammar = {}, format: 'simple' | 'app' = 'simple'): NoteGrammar | string {
  const merged = { ...a }
  for (const key of Object.keys(b) as (keyof NoteGrammar)[]) {
    if (a[key] && a[key] !== b[key]) {
      if (key !== 'gender' || (a.gender !== 'mf' && b.gender !== 'mf')) return 'Conflicting ' + key
      if (b.gender === 'mf') continue
    }
    Object.assign(merged, { [key]: b[key] })
  }
  // App files already passed the versioned codec. Independent editor fields can
  // predate the compact notation and must survive an export/import round trip.
  if (format === 'app') return merged
  if (merged.pos === 'verb' && (merged.gender || merged.number)) return 'Incompatible verb hints'
  if ((merged.reflexive || merged.separable) && (merged.gender || merged.number || (merged.pos && merged.pos !== 'verb'))) return 'Expected a verb'
  return merged
}

export function compactHints(pack: LanguagePack | undefined, cell: string) {
  const hints: NoteGrammar = {}
  let offset = 0
  for (const [i, raw] of cell.split('.').entries()) {
    const token = raw.trim().toLowerCase()
    const field = pack?.fields.find(field => {
      if (field.key === 'reflexive' || field.key === 'separable') return i > 0 && field.key === token
      return (field.key === 'pos') === (i === 0) && Object.prototype.hasOwnProperty.call(field.choices, token)
    })
    const value = token === 'reflexive' || token === 'separable' ? 'yes' : token
    const result = field && mergeHints(hints, { [field.key]: value })
    if (!result || typeof result === 'string') {
      return { error: result || 'Unknown grammar hint “' + token + '”', offset: offset + raw.length - raw.trimStart().length }
    }
    Object.assign(hints, result)
    offset += raw.length + 1
  }
  return { hints }
}
