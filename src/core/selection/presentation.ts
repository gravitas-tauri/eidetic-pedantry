import { grammarWarnings, languagePack } from '../grammar'
import type { Lexeme } from '../lexicon'
import { cardSides, type Card, type Deck, type Note } from '../model'
import { objective } from './practice'

function expression(article: string | undefined, noun: string) {
  if (!article) return noun
  const prefix = article.endsWith('’') ? article : article + ' '
  return noun.toLowerCase().replace("'", '’').startsWith(prefix) ? noun : prefix + noun
}

const genders: Record<string, string> = { m: 'masculine', f: 'feminine', n: 'neuter', mf: 'masculine or feminine' }

export function presentQuestion(card: Pick<Card, 'type' | 'form' | 'noteId'>, note?: Note, deck?: Deck, word?: Lexeme) {
  const sides = cardSides(card, note, deck)
  if (!sides || !note || !deck) return null
  const pack = languagePack(deck.targetLanguageCode)
  const form = card.form
  const gender = objective(card) === 'gender'
  const noun = word?.pos === 'noun' ? word : undefined
  const conflict = grammarWarnings(pack, note.targetText, note.grammar, word).size > 0
  let detail: string | undefined
  if (form && (card.type === 'article' || card.type === 'plural' || card.type === 'declension')) {
    // Use the stored cue and answers even if a later dictionary version changes the word.
    const [lemma, ...cue] = form.prompt.replace(/^___\s*/, '').split(' · ')
    if (lemma && card.type === 'article') {
      if (gender && noun?.lemma === lemma && noun.gender) {
        const article = pack?.definiteArticle(noun, false)
        if (article && form.answers.includes(article)) detail = genders[noun.gender]
      }
      const slot = form.features.slice(4)
      const inflected = noun?.lemma === lemma ? noun.forms[slot]?.[0] ?? (slot === 'nom.pl' ? noun.forms.pl?.[0] : undefined) : undefined
      const text = gender ? lemma : inflected
      if (text) {
        sides.prompt.text = '___ ' + text + (gender || !cue.length ? '' : ' · ' + cue.join(' · '))
        sides.answer.text = form.answers.map(article => expression(article, text)).join(', ')
      } else sides.prompt.text = '___ ' + form.prompt
    } else if (lemma && pack && noun?.lemma === lemma) {
      const source = expression(pack.definiteArticle(noun, noun.tags.includes('plural-only')), lemma)
      const plural = card.type === 'plural' || form.features.endsWith('.pl')
      const article = pack.definiteArticle(noun, plural, card.type === 'plural' ? undefined : form.features.split('.')[0])
      sides.prompt.text = card.type === 'plural' ? source : [source, ...cue].join(' · ')
      sides.answer.text = form.answers.map(answer => expression(article, answer)).join(', ')
    }
  } else if (!form && noun && pack && !conflict) {
    const target = card.type === 'recognition' ? sides.prompt : sides.answer
    const lemma = target.text === noun.lemma
    const knownPlural = pack.plurals(noun).includes(target.text)
    const pluralOnly = noun.tags.includes('plural-only')
    const plural = pluralOnly || note.grammar?.number === 'pl' || !lemma
    if (plural ? knownPlural || (pluralOnly && lemma) : lemma) {
      target.text = expression(pack.definiteArticle(noun, plural), target.text)
    }
  }
  return { ...sides, detail, conflict }
}
