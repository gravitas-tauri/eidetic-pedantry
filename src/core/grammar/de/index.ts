import { definiteArticle, inflectedForms } from './inflectedForms'
import type { LanguagePack } from '../LanguagePack'
import { compactAdjective } from './adjectives'
import { cleanGerman, extract } from './clean'
import { fromWiktextract } from './wiktextract'

export { adjectiveForms } from './adjectives'

export const german: LanguagePack = {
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
  ],
  extract,
  clean: cleanGerman,
  plurals: word => word.pos === 'noun' ? word.forms.pl ?? [] : [],
  fromWiktextract,
  compact: word => word.pos === 'adj' ? { ...word, forms: compactAdjective(word.forms) } : word,
}
