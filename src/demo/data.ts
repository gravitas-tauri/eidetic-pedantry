import type { Event } from '../core/events'
import { languagePack } from '../core/grammar'
import { lexemeId, type Lexeme, type PartOfSpeech } from '../core/lexicon'
import type { CardRecord, Grade } from '../core/model'
import type { SavedLexeme } from '../core/ports/LexiconStore'
import { defaultPractice, type Objective } from '../core/selection/practice'
import type { Selection } from '../core/selection/saved'

type Word = [string, string, PartOfSpeech, string?, string?]

const verbs: Word[] = [
  ['arbeiten', 'work', 'verb', 'arbeite'], ['lernen', 'learn', 'verb', 'lerne'],
  ['spielen', 'play', 'verb', 'spiele'], ['machen', 'do', 'verb', 'mache'],
  ['kochen', 'cook', 'verb', 'koche'], ['wohnen', 'live', 'verb', 'wohne'],
  ['fragen', 'ask', 'verb', 'frage'], ['sagen', 'say', 'verb', 'sage'],
  ['kaufen', 'buy', 'verb', 'kaufe'], ['suchen', 'search', 'verb', 'suche'],
  ['hören', 'hear', 'verb', 'höre'], ['lieben', 'love', 'verb', 'liebe'],
  ['lachen', 'laugh', 'verb', 'lache'], ['tanzen', 'dance', 'verb', 'tanze'],
  ['malen', 'paint', 'verb', 'male'], ['öffnen', 'open', 'verb', 'öffne'],
  ['antworten', 'answer', 'verb', 'antworte'], ['zeigen', 'show', 'verb', 'zeige'],
  ['glauben', 'believe', 'verb', 'glaube'], ['leben', 'live', 'verb', 'lebe'],
]

const germanTravel: Word[] = [
  ['Bahnhof', 'station', 'noun', 'm', 'Bahnhöfe'], ['Zug', 'train', 'noun', 'm', 'Züge'],
  ['Fahrkarte', 'ticket', 'noun', 'f', 'Fahrkarten'], ['Koffer', 'suitcase', 'noun', 'm', 'Koffer'],
  ['Reise', 'journey', 'noun', 'f', 'Reisen'], ['Flughafen', 'airport', 'noun', 'm', 'Flughäfen'],
  ['Hotel', 'hotel', 'noun', 'n', 'Hotels'], ['Zimmer', 'room', 'noun', 'n', 'Zimmer'],
  ['Karte', 'map', 'noun', 'f', 'Karten'], ['Strand', 'beach', 'noun', 'm', 'Strände'],
  ['Pass', 'passport', 'noun', 'm', 'Pässe'], ['Bus', 'bus', 'noun', 'm', 'Busse'],
  ['fahren', 'travel by vehicle', 'verb', 'fahre'], ['reisen', 'travel', 'verb', 'reise'],
  ['fliegen', 'fly', 'verb', 'fliege'], ['buchen', 'book', 'verb', 'buche'],
  ['umsteigen', 'change trains', 'verb', 'steige um'], ['pünktlich', 'punctual', 'adj'],
  ['weit', 'far', 'adj'], ['nah', 'near', 'adj'],
]

const school: Word[] = [
  ['livre', 'Buch', 'noun', 'm', 'livres'], ['cahier', 'Heft', 'noun', 'm', 'cahiers'],
  ['école', 'Schule', 'noun', 'f', 'écoles'], ['classe', 'Klasse', 'noun', 'f', 'classes'],
  ['élève', 'Schüler', 'noun', 'm', 'élèves'], ['professeur', 'Lehrer', 'noun', 'm', 'professeurs'],
  ['stylo', 'Kugelschreiber', 'noun', 'm', 'stylos'], ['table', 'Tisch', 'noun', 'f', 'tables'],
  ['leçon', 'Lektion', 'noun', 'f', 'leçons'], ['question', 'Frage', 'noun', 'f', 'questions'],
  ['étudier', 'studieren', 'verb', 'étudie', 'étudié'], ['parler', 'sprechen', 'verb', 'parle', 'parlé'],
  ['écouter', 'zuhören', 'verb', 'écoute', 'écouté'], ['dessiner', 'zeichnen', 'verb', 'dessine', 'dessiné'],
  ['regarder', 'anschauen', 'verb', 'regarde', 'regardé'], ['aimer', 'mögen', 'verb', 'aime', 'aimé'],
  ['petit', 'klein', 'adj', 'petite', 'petits'], ['grand', 'groß', 'adj', 'grande', 'grands'],
  ['intelligent', 'intelligent', 'adj', 'intelligente', 'intelligents'], ['nouveau', 'neu', 'adj', 'nouvelle', 'nouveaux'],
]

const frenchTravel: Word[] = [
  ['gare', 'station', 'noun', 'f', 'gares'], ['train', 'train', 'noun', 'm', 'trains'],
  ['billet', 'ticket', 'noun', 'm', 'billets'], ['valise', 'suitcase', 'noun', 'f', 'valises'],
  ['voyage', 'journey', 'noun', 'm', 'voyages'], ['aéroport', 'airport', 'noun', 'm', 'aéroports'],
  ['hôtel', 'hotel', 'noun', 'm', 'hôtels'], ['chambre', 'room', 'noun', 'f', 'chambres'],
  ['carte', 'map', 'noun', 'f', 'cartes'], ['plage', 'beach', 'noun', 'f', 'plages'],
  ['passeport', 'passport', 'noun', 'm', 'passeports'], ['bus', 'bus', 'noun', 'm', 'bus'],
  ['voyager', 'travel', 'verb', 'voyage', 'voyagé'], ['réserver', 'book', 'verb', 'réserve', 'réservé'],
  ['visiter', 'visit', 'verb', 'visite', 'visité'], ['marcher', 'walk', 'verb', 'marche', 'marché'],
  ['arriver', 'arrive', 'verb', 'arrive'], ['proche', 'near', 'adj', 'proche', 'proches'],
  ['calme', 'quiet', 'adj', 'calme', 'calmes'], ['rapide', 'fast', 'adj', 'rapide', 'rapides'],
]

const decks = [
  { id: 'demo-verbs', name: 'German verbs', description: 'Everyday actions at home and at work.', targetLanguageCode: 'de', baseLanguageCode: 'en', tag: 'verbs', words: verbs },
  { id: 'demo-de-travel', name: 'German travel', targetLanguageCode: 'de', baseLanguageCode: 'en', tag: 'travel', words: germanTravel },
  { id: 'demo-school', name: 'French school', targetLanguageCode: 'fr', baseLanguageCode: 'de', tag: 'school', words: school },
  { id: 'demo-fr-travel', name: 'French travel', targetLanguageCode: 'fr', baseLanguageCode: 'en', tag: 'travel', words: frenchTravel },
]

function wordLexeme(language: string, [lemma, , pos, first, second]: Word): Lexeme {
  const gender = pos === 'noun' ? first : undefined
  const forms: Record<string, string[]> = {}
  if (pos === 'noun' && second) forms.pl = [second]
  if (pos === 'verb' && first) forms['ind.pres.1.sg'] = [first]
  if (pos === 'verb' && second) forms['ptcp.past'] = [second]
  if (language === 'fr' && pos === 'adj' && first && second) {
    forms['f.sg'] = [first]
    forms['m.pl'] = [second]
    forms['f.pl'] = [first.endsWith('s') ? first : first + 's']
  }
  return { id: lexemeId(language, lemma, pos, gender), lemma, pos, ...(gender && { gender }), forms,
    tags: language === 'fr' && pos === 'verb' && second ? ['aux:avoir'] : [] }
}

/** A fresh synthetic log and repeat selections; no storage or clock is accessed. */
export function demoData(now: Date): { events: Event[], filters: Selection[], last: Selection, lexemes: SavedLexeme[] } {
  const events: Event[] = []
  const lexemes = new Map<string, SavedLexeme>()
  const start = now.getTime() - 15 * 24 * 60 * 60 * 1000
  let sequence = 0
  const envelope = () => {
    const timestamp = new Date(start + sequence).toISOString()
    return { id: `demo-event-${String(++sequence).padStart(5, '0')}`, schemaVersion: 2 as const,
      timestamp, reportedAt: timestamp, parentIds: [] }
  }
  const reviewCards: string[] = []
  for (const { words, tag, ...deck } of decks) {
    events.push({ ...envelope(), type: 'deckChanged', deck: { ...deck, schemaVersion: 2, cardTypes: ['recognition', 'production'] } })
    words.forEach((word, index) => {
      const noteId = `${deck.id}-${index + 1}`
      const lexeme = wordLexeme(deck.targetLanguageCode, word)
      lexemes.set(lexeme.id, { lexeme, version: '2026-01-01', inLexicon: false })
      events.push({ ...envelope(), type: 'noteAdded', note: { id: noteId, schemaVersion: 2, deckId: deck.id,
        targetText: word[0], meaning: word[1], grammar: { pos: word[2], ...(lexeme.gender && { gender: lexeme.gender }) }, tags: [tag] } })
      events.push({ ...envelope(), type: 'noteLinked', noteId, lexemeId: lexeme.id, side: 'target', via: 'import' })
      for (const type of ['recognition', 'production'] as const) {
        const card: CardRecord = { id: `${noteId}-${type}`, schemaVersion: 2, noteId, type }
        events.push({ ...envelope(), type: 'cardAdded', card })
        if (type === 'recognition') reviewCards.push(card.id)
      }
      const forms = languagePack(deck.targetLanguageCode)!.inflectedForms(lexeme)
      for (const form of forms) {
        if (form.status !== 'available' || !(['article', 'plural', 'conjugation', 'agreement'] as string[]).includes(form.kind)) continue
        if (form.kind === 'article' && !['def.nom.sg', 'def.sg'].includes(form.features)) continue
        if (form.kind === 'conjugation' && !['ind.pres.1.sg', 'ind.pc.1.sg'].includes(form.features)) continue
        const card: CardRecord = { id: `${noteId}-${form.kind}-${form.features}`, schemaVersion: 2, noteId, type: form.kind,
          form: { lexemeId: lexeme.id, features: form.features, prompt: form.prompt, answers: form.answers } }
        events.push({ ...envelope(), type: 'cardAdded', card })
      }
    })
  }
  const grades: Grade[] = ['good', 'easy', 'hard', 'again']
  reviewCards.forEach((cardId, index) => {
    const timestamp = new Date(now.getTime() - (14 - index % 14) * 24 * 60 * 60 * 1000 + index * 1000).toISOString()
    const id = `demo-review-${index + 1}`
    events.push({ id: `demo-review-event-${index + 1}`, schemaVersion: 2, parentIds: [], timestamp, type: 'cardReviewed',
      review: { id, schemaVersion: 1, cardId, timestamp, grade: grades[index % grades.length]! } })
  })
  const selection = (name: string, tags: string[], objectives: Objective[], deckIds: string[] = []): Selection => ({
    name, practice: { ...defaultPractice(), tags, decks: deckIds, objectives },
  })
  const filters = [
    selection('Travel', ['travel'], ['recognition', 'production', 'gender', 'plural']),
    selection('School', ['school'], ['recognition', 'production', 'agreement', 'conjugation'], ['demo-school']),
    { name: 'Verbs', practice: { ...defaultPractice(), tags: ['verbs'], decks: ['demo-verbs'],
      objectives: ['recognition', 'production', 'conjugation'], wordTypes: ['verb'] } } satisfies Selection,
  ]
  return { events, filters, last: filters[1]!, lexemes: [...lexemes.values()] }
}