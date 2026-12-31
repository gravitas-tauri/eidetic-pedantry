import { cues, definiteArticle, inflectedForms } from './inflectedForms'
import type { LanguagePack } from '../LanguagePack'
import { compactAdjective } from './adjectives'
import { cleanGerman, extract } from './clean'
import { fromWiktextract } from './wiktextract'

export { adjectiveForms } from './adjectives'

export const german: LanguagePack = {
  cues,
  legacyPluralCue: 'Nominativ Plural',
  headings: { recognition: 'Wiedererkennen', production: 'Produktion', gender: 'Genus', plural: 'Plural', declension: 'Deklination', conjugation: 'Konjugation', agreement: 'Adjektivdeklination' },
  practice: {
    tenses: { pres: 'Present', pret: 'Simple past', perf: 'Perfect', plup: 'Pluperfect', fut1: 'Future I' },
    cases: { nom: 'Nominative', acc: 'Accusative', dat: 'Dative', gen: 'Genitive' },
    strengths: { strong: 'Strong', weak: 'Weak', mixed: 'Mixed' },
  },
  definiteArticle,
  inflectedForms,
  code: 'de',
  fields: [
    { key: 'pos', label: 'Part of speech', choices: { noun: 'Noun', verb: 'Verb', adj: 'Adjective' } },
    {
      key: 'gender', label: 'Gender',
      choices: { m: 'Masculine', f: 'Feminine', n: 'Neuter' },
      abbreviations: { m: 'm.', f: 'f.', n: 'n.' },
    },
    { key: 'number', label: 'Grammatical number', choices: { sg: 'Singular', pl: 'Plural' } },
    { key: 'reflexive', label: 'Reflexive', choices: { yes: 'Yes', no: 'No' } },
    { key: 'separable', label: 'Separable', choices: { yes: 'Yes', no: 'No' } },
  ],
  // Subordinate clauses join separable verbs too. Imperatives distinguish the uses.
  mixedSeparability: word => ['imp.pres.2.sg', 'imp.pres.2.pl'].some(key => {
    const forms = word.forms[key] ?? []
    return forms.some(form => /^\p{L}+$/u.test(form)) && forms.some(form => form.includes(' '))
  }),
  hasAlternatives: text => text.includes('/'),
  pairedNouns,
  extract,
  clean: cleanGerman,
  plurals: word => word.pos === 'noun' ? word.forms.pl ?? [] : [],
  fromWiktextract,
  compact: word => word.pos === 'adj' ? { ...word, forms: compactAdjective(word.forms) } : word,
}

function pairedNouns(text: string) {
  const parts = text.split(/,\s*/)
  const m: string[] = []
  const f: string[] = []
  for (const part of parts) {
    const compact = /^der\/die ([\p{L}-]+)\/in$/u.exec(part)
    if (compact) {
      m.push('der ' + compact[1])
      f.push('die ' + compact[1] + 'in')
      continue
    }
    const pair = part.split(/\s+\/\s+/)
    const masculine = pair.find(value => /^der [\p{L}-]+$/u.test(value))
    const feminine = pair.find(value => /^die [\p{L}-]+in$/u.test(value))
    if (pair.length !== 2 || !masculine || !feminine) return
    m.push(masculine)
    f.push(feminine)
  }
  return { m: m.join(', '), f: f.join(', ') }
}
