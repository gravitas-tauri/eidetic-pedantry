import { mergeHints } from '../importHints'
import type { CleanedText, Hints, NoteGrammar, TargetContent } from '../LanguagePack'

const annotations = new Map<string, NoteGrammar>([
  ['m.', { gender: 'm' }], ['f.', { gender: 'f' }], ['n.', { gender: 'n' }],
  ['sg.', { number: 'sg' }], ['pl.', { number: 'pl' }],
  ['subst.', { pos: 'noun' }], ['v.', { pos: 'verb' }], ['adj.', { pos: 'adj' }],
])

export function extract(targetText: string, onConflict?: (reason: string) => void): TargetContent {
  const match = /^([^()]+?)\s*\(([^()]+)\)$/u.exec(targetText)
  if (!match || !match[1]!.trim() || /\s+\/\s+/.test(targetText)) return { targetText }
  const grammar: NoteGrammar = {}
  const fields = match[2]!.trim().toLowerCase().split(/\s+/).map(token => annotations.get(token))
  if (fields.some(field => !field)) return { targetText }
  for (const field of fields) {
    const merged = mergeHints(grammar, field)
    if (typeof merged === 'string') {
      onConflict?.(merged)
      return { targetText }
    }
    Object.assign(grammar, merged)
  }
  if (grammar.gender) {
    if (grammar.pos && grammar.pos !== 'noun') return { targetText }
    grammar.pos = 'noun'
  }
  return { targetText: match[1]!.trim(), grammar }
}

export function cleanGerman(text: string, explicit?: NoteGrammar): CleanedText {
  if (explicit?.literal) return { kind: 'not-a-word' }
  const content = extract(text.normalize('NFC').trim())
  const grammar = { ...content.grammar, ...explicit }
  const hints: Hints = {}
  let lemma = content.targetText
  const article = /^(der|die|das|ein|eine)\s+(.+)$/iu.exec(lemma)
  if (article) {
    lemma = article[2]!
    const determiner = article[1]!.toLowerCase()
    hints.pos = 'noun'
    // Die can introduce a feminine singular or a plural of any gender.
    if (determiner === 'die' && !grammar.number) hints.plural = true
    else if (grammar.number !== 'pl') {
      if (determiner === 'der') hints.gender = 'm'
      if (determiner === 'das') hints.gender = 'n'
      if (determiner === 'eine' || determiner === 'die') hints.gender = 'f'
    }
  } else if (/^sich\s+/iu.test(lemma)) {
    lemma = lemma.replace(/^sich\s+/iu, '')
    hints.reflexive = true
    hints.pos = 'verb'
  }
  if (grammar.reflexive) hints.reflexive = grammar.reflexive === 'yes'
  if (grammar.pos) hints.pos = grammar.pos
  if (grammar.gender) hints.gender = grammar.gender
  if (grammar.number) hints.plural = grammar.number === 'pl'
  if (!/^\p{L}[\p{L}\p{M}]*(?:[-'’]\p{L}[\p{L}\p{M}]*)*$/u.test(lemma)) return { kind: 'not-a-word' }
  return { kind: 'word', lemma, hints }
}
