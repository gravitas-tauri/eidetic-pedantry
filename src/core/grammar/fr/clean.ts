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
  const hints: Hints = {}

  for (const [, annotation = ''] of text.matchAll(/\(([^)]*)\)/g)) {
    const note = annotation.toLowerCase()
    if (/\badj\./.test(note)) hints.pos = 'adj'
    else if (/\b(qn|qc)\b/.test(note)) hints.pos = 'verb'
  }
  for (const [, annotation = ''] of first.matchAll(/\(([^)]*)\)/g)) {
    const note = annotation.toLowerCase()
    if (/\bpl\./.test(note)) hints.plural = true
    const gender = /\bm\.\s*\/\s*f\./.test(note) ? 'mf' : /\bm\./.test(note) ? 'm' : /\bf\./.test(note) ? 'f' : undefined
    if (gender && hints.pos !== 'adj') {
      hints.gender = gender
      hints.pos ??= 'noun'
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
    hints.pos ??= 'verb'
    while (words.length > 1 && prepositions.has(last())) words.pop()
  }

  let rest = words.join(' ')
  const article = /^(le|la|les|un|une|des)\s+|^l'/i.exec(rest)
  if (article) {
    rest = rest.slice(article[0].length)
    const word = (article[1] ?? "l'").toLowerCase()
    if (word === 'les' || word === 'des') hints.plural = true
    if (!hints.gender && (word === 'le' || word === 'un')) hints.gender = 'm'
    if (!hints.gender && (word === 'la' || word === 'une')) hints.gender = 'f'
    hints.pos ??= 'noun'
  }
  const reflexive = /^se\s+|^s'(?!ils?\b)/i.exec(rest)
  if (reflexive) {
    rest = rest.slice(reflexive[0].length)
    hints.reflexive = true
    hints.pos ??= 'verb'
  }

  if (grammar?.reflexive) hints.reflexive = grammar.reflexive === 'yes'
  if (grammar?.pos) hints.pos = grammar.pos
  if (grammar?.gender) hints.gender = grammar.gender
  if (grammar?.number) hints.plural = grammar.number === 'pl'

  const lemma = (rest.split('/')[0] ?? '').trim()
  if (!lemma || /\s|\.\.\.|…/.test(lemma)) return { kind: 'not-a-word' }
  return { kind: 'word', lemma, hints }
}
