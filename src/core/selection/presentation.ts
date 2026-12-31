import { linkedWarning } from '../lexicon/decision'
import { languagePack } from '../grammar'
import type { Lexeme } from '../lexicon'
import { cardSides, type Card, type Deck, type Note } from '../model'
import { objective, objectives } from './practice'

function expression(article: string | undefined, noun: string) {
  if (!article) return noun
  const prefix = article.endsWith('’') ? article : article + ' '
  return noun.toLowerCase().replace("'", '’').startsWith(prefix) ? noun : prefix + noun
}

export function presentQuestion(card: Pick<Card, 'type' | 'form' | 'noteId'>, note?: Note, deck?: Deck, word?: Lexeme) {
  const sides = cardSides(card, note, deck)
  if (!sides || !note || !deck) return null
  const pack = languagePack(deck.targetLanguageCode)
  const form = card.form
  const kind = objective(card)
  const heading = kind ? pack?.headings[kind] ?? objectives[kind] : ''
  const noun = word?.pos === 'noun' ? word : undefined
  const conflict = !!(pack && word && linkedWarning(pack, note, word))
  const cues = form && word && pack?.cues(form.features, word, form.answers)
  const meaning = kind === 'gender' || kind === 'plural' ? note.meaning : undefined
  if (form && word && pack && cues) {
    sides.prompt.text = cues.lemma ?? word.lemma
    if (kind === 'gender') {
      sides.prompt.text = '___ ' + word.lemma
      sides.answer.text = form.answers.map(article => expression(article, word.lemma)).join(', ')
    } else if (noun && (kind === 'plural' || kind === 'declension')) {
      sides.prompt.text = expression(pack.definiteArticle(noun, noun.tags.includes('plural-only')), noun.lemma)
      const plural = kind === 'plural' || form.features.endsWith('.pl')
      const article = pack.definiteArticle(noun, plural, kind === 'plural' ? undefined : form.features.split('.')[0])
      sides.answer.text = form.answers.map(answer => expression(article, answer)).join(', ')
    } else if (cues.subject) {
      const prefix = cues.subject + (cues.subject.endsWith('’') ? '' : ' ')
      sides.answer.text = form.answers.map(answer => prefix + answer).join(', ')
    }
  } else if (!form && noun && pack && !conflict) {
    const target = card.type === 'recognition' ? sides.prompt : sides.answer
    const lemma = target.text === noun.lemma
    const knownPlural = pack.plurals(noun).includes(target.text)
    const pluralOnly = noun.tags.includes('plural-only')
    const plural = pluralOnly || note.grammar?.number === 'pl' || (!lemma && note.grammar?.number !== 'sg')
    if (plural ? knownPlural || (pluralOnly && lemma) : lemma) {
      target.text = expression(pack.definiteArticle(noun, plural), target.text)
    }
  }
  return { ...sides, heading, lines: cues?.lines ?? [], detail: cues?.detail, meaning, conflict,
    target: deck.targetLanguageCode, base: deck.baseLanguageCode, context: note.context }
}
