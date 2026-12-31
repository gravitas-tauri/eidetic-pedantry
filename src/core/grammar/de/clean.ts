import { lookupHints } from '../lookupHints'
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
    if (grammar.pos && grammar.pos !== 'noun') {
      onConflict?.('Conflicting part of speech')
      return { targetText }
    }
    grammar.pos = 'noun'
  }
  return { targetText: match[1]!.trim(), grammar }
}

export function cleanGerman(text: string, explicit?: NoteGrammar): CleanedText {
  if (explicit?.literal) return { kind: 'not-a-word' }
  const content = extract(text.normalize('NFC').trim())
  const grammar = { ...content.grammar, ...explicit }
  const articleHints: Hints = {}
  let lemma = content.targetText
  const article = /^(der|die|das|ein|eine)\s+(.+)$/iu.exec(lemma)
  if (article) {
    lemma = article[2]!
    const determiner = article[1]!.toLowerCase()
    articleHints.pos = 'noun'
    // Die can introduce a feminine singular or a plural of any gender.
    if (determiner === 'die' && !grammar.number) articleHints.plural = true
    else if (grammar.number !== 'pl') {
      if (determiner === 'der') articleHints.gender = 'm'
      if (determiner === 'das') articleHints.gender = 'n'
      if (determiner === 'eine' || determiner === 'die') articleHints.gender = 'f'
    }
  }
  const placeholderPattern = /(?:^|\s)(?:jmd[smn]?|etw)\.?(?=\s|$)/giu
  const placeholder = placeholderPattern.test(lemma.replace(/[()]/g, ' '))
  lemma = lemma.replace(/\([^)]*\)/gu, ' ').replace(placeholderPattern, ' ').trim()
  const reflexive = /^sich\s+/iu.test(lemma)
  if (reflexive) {
    lemma = lemma.replace(/^sich\s+/iu, '')
  }
  const hints = lookupHints(grammar, articleHints, { reflexive, placeholder })
  if (hints.pos === 'noun') {
    if (!grammar.gender && article?.[1]?.toLowerCase() === 'ein') hints.alternatives = 'masculine-or-neuter'
    if (article?.[1]?.toLowerCase() === 'die' && !grammar.number) {
      hints.alternatives = 'feminine-or-plural'
    }
  }
  if (!/^\p{L}[\p{L}\p{M}]*(?:[-'’]\p{L}[\p{L}\p{M}]*)*$/u.test(lemma)) return { kind: 'not-a-word' }
  return { kind: 'word', lemma, hints }
}
