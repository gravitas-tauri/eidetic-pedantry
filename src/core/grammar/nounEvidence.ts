type Json = Record<string, unknown>
const objects = (value: unknown): Json[] => Array.isArray(value)
  ? value.filter((item): item is Json => !!item && typeof item === 'object') : []
const cases = new Set(['plural', 'plural-only', 'nominative', 'accusative', 'genitive', 'dative'])

/** Only headwords can provide evidence. A generic noun-form template is insufficient. */
export function nounEvidence(input: unknown, language: string) {
  if (!input || typeof input !== 'object') return
  const record = input as Json
  if (record.pos !== 'noun' || record.lang_code !== language ||
      !objects(record.head_templates).some(head => head.name === language + '-noun')) return
  const references = new Set<string>()
  const alternatives = new Map<string, Set<string>>()
  let agent = false
  for (const sense of objects(record.senses)) {
    const tags = Array.isArray(sense.tags) ? sense.tags : []
    if (tags.some(tag => cases.has(tag))) continue
    for (const ref of objects(sense.form_of)) {
      if (typeof ref.word !== 'string' || !ref.word || ref.word === record.word) continue
      if (tags.includes('agent')) agent = true
      else if (!tags.includes('diminutive') && !tags.includes('gerund')) references.add(ref.word)
    }
  }
  for (const entry of objects(record.forms)) {
    if (!Array.isArray(entry.tags) || entry.tags.length !== 1 || typeof entry.form !== 'string') continue
    const tag = entry.tags[0]
    if (tag !== 'masculine' && tag !== 'feminine') continue
    if (!entry.form || /[:\s]/u.test(entry.form) || entry.form === record.word) continue
    if (!alternatives.has(tag)) alternatives.set(tag, new Set())
    alternatives.get(tag)!.add(entry.form)
  }
  return { agent, references, alternatives }
}
