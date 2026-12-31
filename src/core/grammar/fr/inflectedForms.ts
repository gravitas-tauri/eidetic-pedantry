import type { Lexeme } from '../../lexicon'
import { compound, distinct, persons, question, type InflectedFormResult } from '../inflectedForms'

function elides(text: string) {
  const initial = text.normalize('NFD').toLowerCase()[0] ?? ''
  if (/^[aeiouœæ]$/u.test(initial)) return true
  if (/^[bcdfgjklmnpqrstvwxz]$/.test(initial)) return false
  return undefined
}

function noun(word: Lexeme): InflectedFormResult[] {
  if (word.tags.includes('plural-only')) return []
  const vowel = elides(word.lemma)
  const articles = vowel ? ['l’'] : word.gender === 'mf' ? ['le', 'la']
    : word.gender === 'm' ? ['le'] : word.gender === 'f' ? ['la'] : []
  return [
    vowel === undefined || !articles.length
      ? { kind: 'article', features: 'def.sg', status: 'unavailable',
          reason: vowel === undefined ? 'Initial sound unclear' : 'Gender unclear' }
      : question('article', 'def.sg', '___ ' + word.lemma, articles),
    question('plural', 'pl', word.lemma + ' · pluriel', word.forms.pl),
  ]
}

const subjects = ['je', 'tu', 'il', 'nous', 'vous', 'ils']
const pronouns = ['me', 'te', 'se', 'nous', 'vous', 'se']
const avoir = ['ai', 'as', 'a', 'avons', 'avez', 'ont']

function hasPronoun(pronoun: string, text: string) {
  return text.startsWith(pronoun + ' ') || (pronoun.endsWith('e') &&
    (text.startsWith(pronoun[0] + '’') || text.startsWith(pronoun[0] + "'")))
}

function attach(pronoun: string, text: string) {
  if (hasPronoun(pronoun, text)) return text
  if (pronoun.endsWith('e')) {
    const vowel = elides(text)
    if (vowel === undefined) return
    if (vowel) return pronoun[0] + '’' + text
  }
  return pronoun + ' ' + text
}

function present(word: Lexeme, reflexive: boolean, only: boolean): InflectedFormResult[] {
  const lemma = reflexive ? attach('se', word.lemma) : word.lemma
  return persons.map((person, i) => {
    const key = 'ind.pres.' + person
    const features = reflexive ? 'reflexive.' + key : key
    const unclear = { kind: 'conjugation', features, status: 'unavailable', reason: 'Initial sound unclear' } as const
    if (!lemma) return unclear
    const answers: string[] = []
    const subjectsUsed = new Set<string>()
    for (const value of distinct(word.forms[key] ?? [])) {
      // Older saved copies can contain both tables under the same key.
      if (!reflexive && hasPronoun(pronouns[i]!, value)) continue
      const answer = reflexive && !only ? attach(pronouns[i]!, value) : value
      if (!answer) return unclear
      const vowel = i === 0 && elides(answer)
      if (vowel === undefined) return unclear
      subjectsUsed.add(vowel ? 'j’' : subjects[i]!)
      answers.push(answer)
    }
    // A single blank must work for every accepted spelling.
    if (subjectsUsed.size > 1) return unclear
    return question('conjugation', features, lemma + ' · présent de l’indicatif', answers, [...subjectsUsed][0])
  })
}

export function inflectedForms(word: Lexeme): InflectedFormResult[] {
  if (word.pos === 'noun') return noun(word)
  if (word.pos === 'adj') {
    const plural = word.forms.pl ?? []
    return [
      question('agreement', 'f.sg', word.lemma + ' · féminin singulier', word.forms['f.sg']),
      question('agreement', 'm.pl', word.lemma + ' · masculin pluriel', [...(word.forms['m.pl'] ?? []), ...plural]),
      question('agreement', 'f.pl', word.lemma + ' · féminin pluriel', [...(word.forms['f.pl'] ?? []), ...plural]),
    ]
  }
  if (word.tags.includes('reflexive-only')) return present(word, true, true)
  const results = present(word, false, false)
  if (word.tags.includes('reflexive')) results.push(...present(word, true, false))
  const auxiliaries = new Set(word.tags.filter(tag => tag.startsWith('aux:')))
  if (auxiliaries.size === 1 && auxiliaries.has('aux:etre')) return results
  const known = auxiliaries.size === 1 && auxiliaries.has('aux:avoir')
  return results.concat(persons.map((person, i) => compound(word.forms['ptcp.past'], 'ind.pc.' + person,
    word.lemma + ' · passé composé', i === 0 ? 'j’' : subjects[i]!, known ? avoir[i] : undefined)))
}

export function definiteArticle(word: Lexeme, plural: boolean) {
  if (plural) return 'les'
  const article = noun(word)[0]
  return article?.status === 'available' && article.answers.length === 1 ? article.answers[0] : undefined
}

export function cues(features: string, word: Lexeme | undefined, answers: string[]) {
  if (features === 'pl') return { lines: [] }
  if (features === 'def.sg') {
    const gender = word?.gender === 'f' ? 'Féminin' : word?.gender === 'm' ? 'Masculin'
      : word?.gender === 'mf' ? 'Masculin ou féminin' : undefined
    return { lines: [], detail: answers.includes('l’') ? gender : undefined }
  }
  if (/^(f\.sg|[mf]\.pl)$/.test(features)) {
    return { lines: [features.startsWith('f') ? 'Féminin' : 'Masculin', features.endsWith('pl') ? 'Pluriel' : 'Singulier'] }
  }
  const match = /^(reflexive\.)?ind\.(pres|pc)\.(.+)$/.exec(features)
  if (!match) return
  const index = persons.findIndex(key => key === match[3])
  if (index < 0) return
  const subject = subjects[index]!
  const lemma = !word ? undefined : match[1] ? attach('se', word.lemma) : word.lemma
  return { lines: [match[2] === 'pc' ? 'Passé composé' : 'Présent de l’indicatif', subject],
    subject: !index && elides(answers[0] ?? '') ? 'j’' : subject, lemma }
}
