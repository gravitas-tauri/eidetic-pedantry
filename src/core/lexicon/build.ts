import { canonicalLexeme, mergeLexemes, type Lexeme, type PartOfSpeech } from './lexeme'
import { languagePack, nounFeatureKeys, type LanguagePack } from '../grammar'
import { lemmaKey, lexiconFileName, normaliseLemma } from './normalise'

/** Describes one published lexicon version. Written as `manifest.json`. */
export interface LexiconManifest {
  language: string
  /** UTC publication time, or a date for legacy publications. */
  version: string
  sourceDate?: string
  contentHash?: string
  source: string
  licence: string
  counts: Record<PartOfSpeech, number>
  /** Two-letter keys whose file was split by a third letter. */
  split: string[]
  /** File name (without `.json`) to size in bytes. */
  files: Record<string, number>
  /** Extra lemma files needed for a plural with a different file prefix. */
  pluralFiles?: Record<string, string[]>
}

export function pluralFiles(lexemes: readonly Lexeme[], split: readonly string[], pack: LanguagePack) {
  const keys = new Set(split)
  const extra = new Map<string, Set<string>>()
  for (const lexeme of lexemes) {
    const file = lexiconFileName(lexeme.lemma, keys)
    for (const form of pack.plurals(lexeme)) {
      if (lexiconFileName(form, keys) === file) continue
      const key = normaliseLemma(form)
      if (!key) continue
      if (!extra.has(key)) extra.set(key, new Set())
      extra.get(key)!.add(file)
    }
  }
  return Object.fromEntries([...extra].sort(([a], [b]) => compare(a, b)).map(([key, files]) => [key, [...files].sort(compare)]))
}

/** A file over this size is split by the lemma's third letter. */
export const MAX_FILE_BYTES = 300_000

/** Collects lexemes, merging entries that share an ID. */
export class LexiconBuilder {
  readonly #lexemes = new Map<string, Lexeme>()

  add(lexeme: Lexeme): void {
    const existing = this.#lexemes.get(lexeme.id)
    this.#lexemes.set(lexeme.id, existing ? mergeLexemes(existing, lexeme) : lexeme)
  }

  addCounterparts(id: string, counterparts: ReadonlySet<string>): void {
    const word = this.#lexemes.get(id)
    if (!word) throw new Error('Missing noun ' + id)
    this.#lexemes.set(id, { ...word, counterparts: [...new Set([...(word.counterparts ?? []), ...counterparts])] })
  }

  get size(): number {
    return this.#lexemes.size
  }

  /** Every lexeme in canonical form, sorted by ID. */
  lexemes(): Lexeme[] {
    return [...this.#lexemes.values()].map(word => {
      const pack = languagePack(word.id.split(':', 1)[0]!)
      return canonicalLexeme(pack?.compact?.(word) ?? word)
    }).sort((a, b) => compare(a.id, b.id))
  }
}

/** Code-unit order, so output does not depend on the machine's locale. */
export function compare(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0
}

/** One lexeme per line, so a lexicon update reads well as a diff. */
export function serialiseLexemes(lexemes: readonly Lexeme[]): string {
  return lexemes.length ? `[\n${lexemes.map((lexeme) => JSON.stringify(lexeme)).join(',\n')}\n]\n` : '[]\n'
}

export interface Partition {
  files: Map<string, string>
  split: string[]
}

/**
 * Group sorted lexemes into files by the first two letters of the lemma,
 * splitting any file over `maxBytes` by the third letter. Returns each file's
 * serialised text by name.
 */
export function partitionLexemes(lexemes: readonly Lexeme[], maxBytes = MAX_FILE_BYTES): Partition {
  const byTwo = groupBy(lexemes, (lexeme) => lemmaKey(lexeme.lemma, 2))
  const files = new Map<string, string>()
  const split: string[] = []
  for (const [two, group] of byTwo) {
    const text = serialiseLexemes(group)
    if (byteLength(text) <= maxBytes) {
      files.set(two, text)
      continue
    }
    split.push(two)
    for (const [three, part] of groupBy(group, (lexeme) => lemmaKey(lexeme.lemma, 3))) {
      files.set(`${two}-${three[2]}`, serialiseLexemes(part))
    }
  }
  return { files: new Map([...files].sort(([a], [b]) => compare(a, b))), split: split.sort(compare) }
}

export function byteLength(text: string): number {
  return new TextEncoder().encode(text).length
}

function groupBy<T>(items: readonly T[], key: (item: T) => string): Map<string, T[]> {
  const groups = new Map<string, T[]>()
  for (const item of items) {
    const name = key(item)
    const group = groups.get(name)
    if (group) group.push(item)
    else groups.set(name, [item])
  }
  return groups
}

export function countByPartOfSpeech(lexemes: readonly Lexeme[]): Record<PartOfSpeech, number> {
  const counts: Record<PartOfSpeech, number> = { noun: 0, verb: 0, adj: 0 }
  for (const lexeme of lexemes) counts[lexeme.pos]++
  return counts
}

/** `manifest.json` text with a fixed key order. */
export function serialiseManifest(manifest: LexiconManifest): string {
  const ordered: LexiconManifest = {
    language: manifest.language,
    version: manifest.version,
    sourceDate: manifest.sourceDate,
    contentHash: manifest.contentHash,
    source: manifest.source,
    licence: manifest.licence,
    counts: { noun: manifest.counts.noun, verb: manifest.counts.verb, adj: manifest.counts.adj },
    split: [...manifest.split].sort(compare),
    ...(manifest.pluralFiles && Object.keys(manifest.pluralFiles).length && { pluralFiles: manifest.pluralFiles }),
    files: Object.fromEntries(Object.entries(manifest.files).sort(([a], [b]) => compare(a, b))),
  }
  return `${JSON.stringify(ordered, null, 2)}\n`
}

export interface LexiconChange {
  id: string
  /** What differs, such as `tags` or `forms.pl`. */
  fields: string[]
}

export interface LexiconDiff {
  added: string[]
  removed: string[]
  changed: LexiconChange[]
}

/** Compare two versions of a lexicon. Both lists are canonical lexemes. */
export function diffLexicons(before: readonly Lexeme[], after: readonly Lexeme[]): LexiconDiff {
  const old = new Map(before.map((lexeme) => [lexeme.id, lexeme]))
  const added: string[] = []
  const changed: LexiconChange[] = []
  for (const lexeme of after) {
    const previous = old.get(lexeme.id)
    old.delete(lexeme.id)
    if (!previous) added.push(lexeme.id)
    else {
      const fields = changedFields(previous, lexeme)
      if (fields.length) changed.push({ id: lexeme.id, fields })
    }
  }
  return { added: added.sort(compare), removed: [...old.keys()].sort(compare), changed: changed.sort((a, b) => compare(a.id, b.id)) }
}

function changedFields(a: Lexeme, b: Lexeme): string[] {
  const fields: string[] = []
  for (const key of nounFeatureKeys) if (a[key] !== b[key]) fields.push(key)
  if (JSON.stringify(a.counterparts) !== JSON.stringify(b.counterparts)) fields.push('counterparts')
  if (JSON.stringify(a.tags) !== JSON.stringify(b.tags)) fields.push('tags')
  const keys = [...new Set([...Object.keys(a.forms), ...Object.keys(b.forms)])].sort(compare)
  for (const key of keys) {
    if (JSON.stringify(a.forms[key]) !== JSON.stringify(b.forms[key])) fields.push(`forms.${key}`)
  }
  return fields
}
