import {
  byteLength, countByPartOfSpeech, languagePack, lexemeId, partitionLexemes, pluralFiles,
  type Lexeme,
} from '../../../src/core/lexicon'
import { fetchLexicon } from '../../../src/infra/lexicon/fetchLexicon'

function noun(language: string, lemma: string, gender: string, plural: string): Lexeme {
  return { id: lexemeId(language, lemma, 'noun', gender), lemma, pos: 'noun', gender, forms: { pl: [plural] }, tags: [] }
}

function verb(language: string, lemma: string, imperatives?: string[]): Lexeme {
  return {
    id: lexemeId(language, lemma, 'verb'), lemma, pos: 'verb',
    forms: imperatives ? { 'imp.pres.2.pl': imperatives } : {}, tags: imperatives ? ['separable'] : [],
  }
}

function adjective(language: string, lemma: string, forms: Lexeme['forms'] = {}): Lexeme {
  return { id: lexemeId(language, lemma, 'adj'), lemma, pos: 'adj', forms, tags: [] }
}

const german = [
  noun('de', 'Haus', 'n', 'Häuser'), noun('de', 'Essen', 'n', 'Essen'),
  verb('de', 'essen'), verb('de', 'erinnern'), verb('de', 'fühlen'), verb('de', 'laufen'),
  verb('de', 'anfangen', ['fangt an']), verb('de', 'übersetzen', ['übersetzt', 'setzt über']),
  adjective('de', 'schnell'),
]
const french = [
  noun('fr', 'tour', 'm', 'tours'), noun('fr', 'tour', 'f', 'tours'),
  noun('fr', 'touareg', 'mf', 'Touaregs'), adjective('fr', 'touareg', { pl: ['Touaregs'] }),
  noun('fr', 'Berbère', 'mf', 'Berbères'), adjective('fr', 'berbère', { pl: ['berbères'] }),
  noun('fr', 'travail', 'm', 'travaux'), noun('fr', 'ail', 'm', 'aulx'),
  noun('fr', 'artisan', 'm', 'artisans'), noun('fr', 'artisane', 'f', 'artisanes'),
  noun('fr', 'Arabe', 'mf', 'Arabes'), verb('fr', 'former'), verb('fr', 'perdre'),
  adjective('fr', 'impérial', { 'f.sg': ['impériale'], 'm.pl': ['impériaux'], 'f.pl': ['impériales'] }),
]

// Exercise the production manifest, plural index and ranking without a published dictionary.
export function dictionary(language: 'de' | 'fr', omit?: string) {
  const words = (language === 'de' ? german : french).filter(word => word.id !== omit)
  const { files, split } = partitionLexemes(words.sort((a, b) => a.id < b.id ? -1 : 1))
  const manifest = {
    language, version: '2026-01-01', source: 'fixture', licence: 'test', split,
    counts: countByPartOfSpeech(words), pluralFiles: pluralFiles(words, split, languagePack(language)!),
    files: Object.fromEntries([...files].map(([key, body]) => [key, byteLength(body)])),
  }
  return fetchLexicon({
    baseUrl: '/', online: () => true, reportError: (_, cause) => { throw cause },
    fetch: async url => {
      const name = String(url).split('/').pop()!
      if (name === 'manifest.json') return Response.json(manifest)
      const body = files.get(name.replace(/\.json$/, ''))
      if (!body) throw new Error('Unexpected fixture request ' + url)
      return new Response(body)
    },
  })
}
