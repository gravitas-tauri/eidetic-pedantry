import { definiteArticle, inflectedForms } from './inflectedForms'
import type { LanguagePack, NoteGrammar, TargetContent } from '../LanguagePack'
import { cleanFrench } from './clean'
import { fromWiktextract } from './wiktextract'

const annotations = new Map<string, NoteGrammar>(Object.entries({
  'n.': { pos: 'noun' }, 'v.': { pos: 'verb' }, 'adj.': { pos: 'adj' },
  'm.': { gender: 'm' }, 'f.': { gender: 'f' }, 'm./f.': { gender: 'mf' },
  'sg.': { number: 'sg' }, 'pl.': { number: 'pl' },
} satisfies Record<string, NoteGrammar>))

/** Only split an unambiguous suffix. Separate alternatives can have different grammar. */
function extract(targetText: string): TargetContent {
  const match = /^([^()]+?)\s*\(([^()]+)\)$/u.exec(targetText)
  if (!match || !match[1]!.trim() || /\s+\/\s+/.test(match[1]!)) return { targetText }
  const grammar: NoteGrammar = {}
  for (const token of match[2]!.trim().toLowerCase().replace(/m\.\s*\/\s*f\./g, 'm./f.').split(/\s+/)) {
    const field = annotations.get(token)
    if (!field || Object.keys(field).some(key => key in grammar)) return { targetText }
    Object.assign(grammar, field)
  }
  if (grammar.gender) grammar.pos ??= 'noun'
  return { targetText: match[1]!.trim(), grammar }
}

export const french: LanguagePack = {
  practice: { tenses: { pres: 'Present', pc: 'Passé composé' } },
  definiteArticle,
  inflectedForms,
  code: 'fr',
  fields: [
    { key: 'pos', label: 'Part of speech', choices: { noun: 'Noun', verb: 'Verb', adj: 'Adjective' } },
    {
      key: 'gender', label: 'Gender',
      choices: { m: 'Masculine', f: 'Feminine', mf: 'Masculine or feminine' },
      abbreviations: { m: 'm.', f: 'f.', mf: 'm./f.' },
      compatible: (hint, value) => hint === value || hint === 'mf' || value === 'mf',
    },
    { key: 'number', label: 'Grammatical number', choices: { sg: 'Singular', pl: 'Plural' } },
  ],
  extract,
  clean: cleanFrench,
  plurals({ pos, forms }) {
    if (pos === 'noun') return forms.pl ?? []
    if (pos === 'adj') return [...(forms.pl ?? []), ...(forms['m.pl'] ?? []), ...(forms['f.pl'] ?? [])]
    return []
  },
  fromWiktextract: record => fromWiktextract(record, 'fr'),
}
