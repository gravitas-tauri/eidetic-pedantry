import { mergeHints } from '../importHints'
import { cues, definiteArticle, inflectedForms } from './inflectedForms'
import type { LanguagePack, NoteGrammar, TargetContent } from '../LanguagePack'
import { cleanFrench } from './clean'
import { fromWiktextract } from './wiktextract'

const annotations = new Map<string, NoteGrammar>(Object.entries({
  'n.': { pos: 'noun' }, 'v.': { pos: 'verb' }, 'adj.': { pos: 'adj' },
  'm.': { gender: 'm' }, 'f.': { gender: 'f' }, 'm./f.': { gender: 'mf' },
  'sg.': { number: 'sg' }, 'pl.': { number: 'pl' },
} satisfies Record<string, NoteGrammar>))

/** Only split an unambiguous suffix. Separate alternatives can have different grammar. */
function extract(targetText: string, onConflict?: (reason: string) => void): TargetContent {
  const match = /^([^()]+?)\s*\(([^()]+)\)$/u.exec(targetText)
  if (!match || !match[1]!.trim() || /\s+\/\s+/.test(match[1]!)) return { targetText }
  const grammar: NoteGrammar = {}
  const fields = match[2]!.trim().toLowerCase().replace(/m\.\s*\/\s*f\./g, 'm./f.').split(/\s+/).map(token => annotations.get(token))
  if (fields.some(field => !field)) return { targetText }
  for (const field of fields) {
    const merged = mergeHints(grammar, field)
    if (typeof merged === 'string') {
      onConflict?.(merged)
      return { targetText }
    }
    Object.assign(grammar, merged)
  }
  if (grammar.gender) grammar.pos ??= 'noun'
  return { targetText: match[1]!.trim(), grammar }
}

export const french: LanguagePack = {
  cues,
  headings: { recognition: 'Reconnaissance', production: 'Production', gender: 'Genre', plural: 'Pluriel', declension: 'Déclinaison', conjugation: 'Conjugaison', agreement: 'Accord' },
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
    { key: 'reflexive', label: 'Reflexive', choices: { yes: 'Yes', no: 'No' } },
  ],
  hasAlternatives: text => text.replace(/\b(?:qn\/qc|qc\/qn)\b/giu, '').includes('/'),
  pairedNouns,
  adjectiveAlternatives,
  extract,
  clean: cleanFrench,
  plurals({ pos, forms }) {
    if (pos === 'noun') return forms.pl ?? []
    if (pos === 'adj') return [...(forms.pl ?? []), ...(forms['m.pl'] ?? []), ...(forms['f.pl'] ?? [])]
    return []
  },
  fromWiktextract: (record, mode) => fromWiktextract(record, 'fr', mode),
}

function pairedNouns(text: string, onConflict?: (reason: string) => void) {
  const parts = text.split(/\s+\/\s+/).map(text => extract(text, onConflict))
  if (parts.length !== 2 || parts.some(p => p.grammar?.pos !== 'noun' || p.grammar.number === 'pl')) return
  const m = parts.find(p => p.grammar?.gender === 'm')?.targetText
  const f = parts.find(p => p.grammar?.gender === 'f')?.targetText
  if (!m || !f || m === f || m.includes('/') || f.includes('/')) return
  const masculine = cleanFrench(m)
  const feminine = cleanFrench(f)
  if (masculine.kind === 'word' && feminine.kind === 'word' && masculine.lemma === feminine.lemma) return
  const hints: Partial<Record<'m' | 'f', Pick<NoteGrammar, 'number'>>> = {}
  for (const { grammar } of parts) {
    if (grammar?.number === 'sg' && (grammar.gender === 'm' || grammar.gender === 'f')) hints[grammar.gender] = { number: 'sg' }
  }
  return { m, f, hints }
}

function adjectiveAlternatives(text: string) {
  const match = /^([\p{L}-]+)\s*\/\s*([\p{L}-]+)(?:\s*\/\s*([\p{L}-]+))?\s*\((m\. pl\. )?adj\.\)$/iu.exec(text)
  if (!match || !!match[3] !== !!match[4]) return
  const forms: [string, string][] = [['f.sg', match[2]!]]
  if (match[3]) forms.push(['m.pl', match[3]])
  return { lemma: match[1]!, forms }
}
