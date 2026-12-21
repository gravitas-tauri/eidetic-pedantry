import type { Gender, PartOfSpeech } from './lexeme'

/** What a note's target text says about the word, from its article and annotations. */
export interface Hints {
  pos?: PartOfSpeech
  gender?: Gender
  plural?: boolean
  reflexive?: boolean
}

/** A note's target text reduced to the lemma to look up, or a phrase, which is never looked up. */
export type CleanedText =
  | { kind: 'word'; lemma: string; hints: Hints }
  | { kind: 'not-a-word' }

export type CleaningRules = (targetText: string) => CleanedText

const rules: Record<string, CleaningRules> = { fr: cleanFrench }

/** The cleaning rules for a language, or undefined when the language has no lexicon. */
export function cleaningRules(language: string): CleaningRules | undefined {
  return Object.prototype.hasOwnProperty.call(rules, language) ? rules[language] : undefined
}

export function lexiconLanguages(): string[] {
  return Object.keys(rules).sort()
}

const valency = new Set(['qn', 'qc', 'qn/qc', 'qc/qn'])
const prepositions = new Set(['de', 'à', "d'"])

/**
 * French rules. Removes leading articles (*le*, *la*, *l'*, *les*, *un*,
 * *une*, *des*), the reflexive pronoun *se* or *s'*, bracketed annotations and trailing *qn* or *qc*,
 * and keeps what they say as hints. For *a/b* and *a / b* the first word is
 * used. Anything still containing a space or an ellipsis is not a word.
 */
export function cleanFrench(targetText: string): CleanedText {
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
    const gender: Gender | undefined = /\bm\.\s*\/\s*f\./.test(note) ? 'mf' : /\bm\./.test(note) ? 'm' : /\bf\./.test(note) ? 'f' : undefined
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
  const reflexive = /^se\s+|^s'/i.exec(rest)
  if (reflexive) {
    rest = rest.slice(reflexive[0].length)
    hints.reflexive = true
    hints.pos ??= 'verb'
  }

  const lemma = (rest.split('/')[0] ?? '').trim()
  if (!lemma || /\s|\.\.\.|…/.test(lemma)) return { kind: 'not-a-word' }
  return { kind: 'word', lemma, hints }
}
