import { lookupHints } from '../lookupHints'
import type { CleanedText, Hints, NoteGrammar } from '../LanguagePack'

const valency = new Set(['qn', 'qc', 'qn/qc', 'qc/qn'])
const prepositions = new Set(['de', 'à', "d'"])

/**
 * French rules. Removes leading articles (*le*, *la*, *l'*, *les*, *un*,
 * *une*, *des*), the reflexive pronoun *se* or *s'*, bracketed annotations and trailing *qn* or *qc*,
 * and keeps what they say as hints. For *a/b* and *a / b* the first word is
 * used. Anything still containing a space or an ellipsis is not a word.
 */
export function cleanFrench(targetText: string, grammar?: NoteGrammar): CleanedText {
  if (grammar?.literal) return { kind: 'not-a-word' }
  const text = targetText.normalize('NFC').replace(/[’ʼ]/g, "'").trim()
  const [first = ''] = text.split(/\s+\/\s+/)
  const labels: NoteGrammar = {}
  const articleHints: Hints = {}
  let placeholder = false

  for (const [, annotation = ''] of text.matchAll(/\(([^)]*)\)/g)) {
    const note = annotation.toLowerCase()
    if (/\badj\./.test(note)) labels.pos = 'adj'
    else if (/\b(qn|qc)\b/.test(note)) placeholder = true
  }
  for (const [, annotation = ''] of first.matchAll(/\(([^)]*)\)/g)) {
    const note = annotation.toLowerCase()
    if (/\bpl\./.test(note)) labels.number = 'pl'
    const gender = /\bm\.\s*\/\s*f\./.test(note) ? 'mf' : /\bm\./.test(note) ? 'm' : /\bf\./.test(note) ? 'f' : undefined
    if (gender && labels.pos !== 'adj') {
      labels.gender = gender
      labels.pos ??= 'noun'
    }
  }

  const words = first.replace(/\([^)]*\)/g, ' ').trim().split(/\s+/).filter(Boolean)
  let removedValency = false
  const last = () => words[words.length - 1]!.toLowerCase()
  while (words.length && valency.has(last())) {
    words.pop()
    removedValency = true
  }
  if (removedValency) {
    while (words.length > 1 && prepositions.has(last())) words.pop()
  }

  let rest = words.join(' ')
  const article = /^(le|la|les|un|une|des)\s+|^l'/i.exec(rest)
  if (article) {
    rest = rest.slice(article[0].length)
    const word = (article[1] ?? "l'").toLowerCase()
    if (word === 'les' || word === 'des') articleHints.plural = true
    if (word === 'le' || word === 'un') articleHints.gender = 'm'
    if (word === 'la' || word === 'une') articleHints.gender = 'f'
    articleHints.pos = 'noun'
  }
  const reflexive = /^se\s+|^s'(?!ils?\b)/i.exec(rest)
  if (reflexive) {
    rest = rest.slice(reflexive[0].length)
  }
  const hints = lookupHints({ ...labels, ...grammar }, articleHints, { placeholder: placeholder || removedValency, reflexive: !!reflexive })

  const lemma = (rest.split('/')[0] ?? '').trim()
  if (!lemma || /\s|\.\.\.|…/.test(lemma)) return { kind: 'not-a-word' }
  return { kind: 'word', lemma, hints }
}
