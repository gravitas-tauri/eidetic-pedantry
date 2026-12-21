import type { Lexeme } from '../../lexicon/lexeme'

type Forms = Lexeme['forms']

// Each row is masculine, feminine, neuter, plural. The extract includes
// articles for weak and mixed forms and both bare and negative mixed plurals.
const columns = ['m.sg', 'f.sg', 'n.sg', 'pl']
const patterns = {
  strong: {
    nom: ['-er', '-e', '-es', '-e'],
    acc: ['-en', '-e', '-es', '-e'],
    dat: ['-em', '-er', '-em', '-en'],
    gen: ['-en', '-er', '-en', '-er'],
  },
  weak: {
    nom: ['der -e', 'die -e', 'das -e', 'die -en'],
    acc: ['den -en', 'die -e', 'das -e', 'die -en'],
    dat: ['dem -en', 'der -en', 'dem -en', 'den -en'],
    gen: ['des -en', 'der -en', 'des -en', 'der -en'],
  },
  mixed: {
    nom: ['ein -er', 'eine -e', 'ein -es', '-en|keine -en'],
    acc: ['einen -en', 'eine -e', 'ein -es', '-en|keine -en'],
    dat: ['einem -en', 'einer -en', 'einem -en', '-en|keinen -en'],
    gen: ['eines -en', 'einer -en', 'eines -en', '-en|keiner -en'],
  },
}

const slots = Object.entries(patterns).flatMap(([declension, cases]) =>
  Object.entries(cases).flatMap(([name, row]) => row.map((pattern, index) => ({
    key: [declension, name, columns[index]].join('.'),
    variants: pattern.split('|'),
  }))),
)

const degrees = ['', 'comp.', 'sup.']

function inflect(stems: string[], variants: string[]) {
  return stems.flatMap(stem => variants.map(pattern => pattern.replace('-', () => stem)))
}

/** Infer each degree independently, including irregular stems like gut, besser, best. */
export function compactAdjective(forms: Forms): Forms {
  const compact = { ...forms }
  for (const prefix of degrees) {
    const nominatives = forms[prefix + 'strong.nom.f.sg']
    if (!nominatives?.length || !nominatives.every(form => form.length > 1 && form.endsWith('e'))) continue
    // Never fill in a gap in the source by extrapolation.
    if (!slots.every(slot => forms[prefix + slot.key])) continue
    const stems = nominatives.map(form => form.slice(0, -1))
    compact[prefix + 'stem'] = stems
    for (const { key, variants } of slots) {
      const actual = forms[prefix + key]!
      const generated = inflect(stems, variants)
      if (actual.length === generated.length && actual.every((form, i) => form === generated[i])) {
        delete compact[prefix + key]
      }
    }
  }
  return compact
}

/** Expand a compact adjective on demand. Explicit variants and older full tables take precedence. */
export function adjectiveForms(word: Lexeme): Forms {
  if (word.pos !== 'adj') throw new TypeError('Expected an adjective')
  const forms = { ...word.forms }
  for (const prefix of degrees) {
    const stems = forms[prefix + 'stem']
    if (!stems) continue
    delete forms[prefix + 'stem']
    for (const { key, variants } of slots) forms[prefix + key] ??= inflect(stems, variants)
  }
  return forms
}
