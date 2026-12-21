const ligatures: Record<string, string> = { 'œ': 'oe', 'æ': 'ae', 'ß': 'ss' }

/** Lower case without accents, for matching a cleaned lemma: *Écrire* and *ecrire* are equal. */
export function normaliseLemma(text: string): string {
  return text
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[œæß]/g, (letter) => ligatures[letter]!)
    .normalize('NFC')
}

/** The first `length` letters a–z of the normalised lemma, padded with `_`. */
export function lemmaKey(lemma: string, length: number): string {
  return normaliseLemma(lemma).replace(/[^a-z]/g, '').slice(0, length).padEnd(length, '_')
}

/**
 * Name of the lexicon file that holds `lemma`: two letters, such as `oa`, or
 * two letters, a hyphen and a third letter, such as `re-a`, when the two-letter
 * file was split.
 */
export function lexiconFileName(lemma: string, split: ReadonlySet<string>): string {
  const two = lemmaKey(lemma, 2)
  return split.has(two) ? `${two}-${lemmaKey(lemma, 3)[2]}` : two
}
