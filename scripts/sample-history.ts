/**
 * Write a synthetic study history to `data/backups/`, for trying the app by hand.
 * See data/backups/README.md. The same date always gives the same file.
 */
import { readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import type { Event } from '../src/core/events'
import type { Lexeme } from '../src/core/lexicon'
import type { CardType, Deck, Grade, Note, SchedulingState } from '../src/core/model'
import { createFsrsScheduler } from '../src/infra/scheduler/fsrs'

const root = join(import.meta.dirname, '..')
const date = process.argv[2] ?? new Date().toISOString().slice(0, 10)
const now = Date.parse(`${date}T12:00:00.000Z`)
if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !Number.isFinite(now)) throw new Error('Usage: sample-history.ts [YYYY-MM-DD]')

const DAY = 86_400_000
const MINUTE = 60_000
/** Events before this day use version 1, later ones version 2, as on a device that was upgraded. */
const UPGRADE = -45
const day = (days: number, minutes = 0) => new Date(now + days * DAY + minutes * MINUTE).toISOString()
const after = (time: string) => new Date(Date.parse(time) + 1).toISOString()

let seed = 20261222
const random = () => (seed = (seed * 48271) % 2147483647) / 2147483647

const scheduler = createFsrsScheduler()
const events: Event[] = []

type Payload<T = Event> = T extends Event ? Omit<T, 'id' | 'schemaVersion' | 'timestamp' | 'reportedAt' | 'parentIds'> : never
interface Options {
  /** Position in history, when it differs from the clock's reading. */
  ordered?: string
  parents?: string[]
  version?: 1 | 2
}

function add(id: string, time: string, payload: Payload, { ordered = time, parents = [], version }: Options = {}): string {
  const schemaVersion = version ?? (time < day(UPGRADE) ? 1 : 2)
  events.push((schemaVersion === 1
    ? { id, schemaVersion, timestamp: ordered, ...payload }
    : { id, schemaVersion, timestamp: ordered, ...(payload.type !== 'cardReviewed' && { reportedAt: time }), parentIds: parents, ...payload }) as Event)
  return id
}

const deck = (id: string, name: string, targetLanguageCode: string): Deck => ({ id, schemaVersion: 2, name, targetLanguageCode, baseLanguageCode: 'en' })

/** Add a note and its cards. IDs keep the note before its cards at the same time. */
function addNote(id: string, time: string, targetText: string, meaning: string, { types = ['recognition'], version, ...extra }: Partial<Note> & { types?: CardType[], version?: 1 | 2 } = {}): Note {
  const note: Note = { id, schemaVersion: 2, deckId: 'default', targetText, meaning, tags: [], ...extra }
  add(`${id}-1-note`, time, { type: 'noteAdded', note }, { version })
  for (const type of types) add(`${id}-2-${type}`, time, { type: 'cardAdded', card: { id: `${id}-${type}`, schemaVersion: 2, noteId: id, type } }, { version })
  return note
}

function review(id: string, cardId: string, time: string, grade: Grade, options?: Options & { elapsedTimeMs?: number }): string {
  const { elapsedTimeMs, ...rest } = options ?? {}
  return add(id, time, { type: 'cardReviewed', review: { id, schemaVersion: 1, cardId, timestamp: time, grade, ...(elapsedTimeMs !== undefined && { elapsedTimeMs }) } }, rest)
}

// Decks: created and renamed in both versions, and two that were deleted.
const german = deck('german', 'Reisen', 'de')
const first = day(-150)
add('deck-default', first, { type: 'deckChanged', deck: deck('default', 'Default', 'fr') })
add('deck-german', first, { type: 'deckChanged', deck: german })
add('deck-german-rename-1', day(-120), { type: 'deckChanged', deck: { ...german, name: 'Deutsch' } })
add('deck-german-rename-2', day(-20), { type: 'deckChanged', deck: { ...german, name: 'German' } }, { parents: ['deck-german-rename-1'] })
add('deck-old-1', day(-140), { type: 'deckChanged', deck: deck('old-1', 'Spanish trial', 'es') })
add('deck-old-1-delete', day(-139), { type: 'deckDeleted', deckId: 'old-1' })
add('deck-old-2', day(-12), { type: 'deckChanged', deck: deck('old-2', 'Italian trial', 'it') })
add('deck-old-2-delete', day(-11), { type: 'deckDeleted', deckId: 'old-2' }, { parents: ['deck-old-2'] })

// Everyday study: words added over four months and reviewed when due, on most evenings.
const french = `la maison:house|le livre:book|manger:to eat|petit:small|le chien:dog|le chat:cat|l'arbre:tree|la voiture:car|le pain:bread|l'eau:water
la fenêtre:window|la porte:door|la rue:street|la ville:town|le pont:bridge|la plage:beach|la montagne:mountain|le ciel:sky|la pluie:rain|la neige:snow
le soleil:sun|la lune:moon|la table:table|la chaise:chair|le lit:bed|la cuisine:kitchen|le jardin:garden|la fleur:flower|l'oiseau:bird|le poisson:fish
le fromage:cheese|la pomme:apple|le lait:milk|le café:coffee|le thé:tea|acheter:to buy|vendre:to sell|ouvrir:to open|fermer:to close|courir:to run
dormir:to sleep|écrire:to write|lire:to read|parler:to speak|écouter:to listen|grand:big|rouge:red|vert:green|jeune:young|vieux:old`
const germanWords = `das Haus:house|das Buch:book|gehen:to go|der Hund:dog|die Katze:cat|der Baum:tree|das Auto:car|das Brot:bread|das Wasser:water|das Fenster:window
die Tür:door|die Straße:street|die Stadt:town|die Brücke:bridge|der Strand:beach|der Berg:mountain|der Himmel:sky|der Regen:rain|der Schnee:snow|die Sonne:sun
der Mond:moon|der Tisch:table|der Stuhl:chair|das Bett:bed|die Küche:kitchen|der Garten:garden|die Blume:flower|der Vogel:bird|der Fisch:fish|der Käse:cheese
der Apfel:apple|die Milch:milk|kaufen:to buy|verkaufen:to sell|öffnen:to open`
const words = (text: string, deckId: string) => text.split(/[|\n]/).map(pair => {
  const [target, meaning] = pair.split(':') as [string, string]
  return { target, meaning, deckId }
})
const vocabulary = [...words(french, 'default'), ...words(germanWords, 'german')]

interface Studied { id: string, state: SchedulingState, added: number, reviews: number }
const studied: Studied[] = []
vocabulary.forEach(({ target, meaning, deckId }, i) => {
  const id = `word-${String(i + 1).padStart(3, '0')}`
  // Later words are more recent, so every stage of learning is present.
  const added = -130 + Math.floor(((i * 37) % vocabulary.length) / vocabulary.length * 126)
  const types: CardType[] = i % 5 === 0 ? ['recognition', 'production'] : ['recognition']
  addNote(id, day(added), target, meaning, { deckId, types, ...(i % 10 === 0 && { source: 'Sample vocabulary', tags: ['basics'] }) })
  for (const type of types) studied.push({ id: `${id}-${type}`, state: scheduler.initialState(day(added)), added, reviews: 0 })
})
// Evenings at 18:00 UTC. The last is two days before the date, so some cards are overdue.
for (let evening = -130; evening <= -2; evening++) {
  if (random() < 0.12) continue
  let minute = 6 * 60
  for (const card of studied) {
    if (card.added > evening || scheduler.dueDate(card.state) > day(evening, minute)) continue
    const roll = random()
    const grade: Grade = card.reviews && roll < 0.12 ? 'again' : roll < 0.24 ? 'hard' : roll < 0.86 ? 'good' : 'easy'
    const time = day(evening, minute++)
    review(`review-${card.id}-${String(++card.reviews).padStart(2, '0')}`, card.id, time, grade, { elapsedTimeMs: Math.round(2000 + random() * 9000) })
    card.state = scheduler.review(card.state, grade, time)
  }
}

// Notes that each show one condition. The context appears on the back of the card.
const show = (text: string) => ({ context: `Sample: ${text}` })
const recognised = (id: string) => `${id}-recognition`
for (const [i, [target, meaning]] of ([['la clé', 'key'], ['le nuage', 'cloud'], ['la forêt', 'forest']] as const).entries()) {
  addNote(`new-${i + 1}`, day(-3, i), target, meaning, show('new card'))
}

for (const version of [1, 2] as const) {
  const start = version === 1 ? -100 : -30
  const name = (label: string) => `${label}-v${version}`
  const [river, island, lake, storm, friend, uncle] = version === 1
    ? [['le fleuve', 'river'], ['île', 'island'], ['le lac', 'lake'], ['un orage', 'storm'], ['un ami', 'friend'], ['un oncle', 'uncle']] as const
    : [['la rivière', 'river'], ['école', 'school'], ['la mer', 'sea'], ['le vent', 'wind'], ['une amie', 'friend'], ['une tante', 'aunt']] as const

  const edited = addNote(name('edited'), day(start), river[0], 'rivr', show(`corrected note, event version ${version}`))
  add(name('edited') + '-edit', day(start + 1), { type: 'noteEdited', note: { ...edited, meaning: river[1], tags: ['corrected'] } }, { parents: [name('edited') + '-1-note'] })
  add(name('edited') + '-decline', day(start + 1, 5), { type: 'noteLinkDeclined', noteId: edited.id })

  addNote(name('deleted'), day(start), island[0], island[1], show('deleted note'))
  review(name('deleted') + '-review', recognised(name('deleted')), day(start + 1), 'good')
  add(name('deleted') + '-delete', day(start + 2), { type: 'noteDeleted', noteId: name('deleted') }, { parents: [name('deleted') + '-1-note'] })

  // Version 1's card is graded again after the undo. Version 2's is new again.
  addNote(name('undone'), day(start), lake[0], lake[1], show(version === 1 ? 'undone review, then graded again' : 'only review undone, so new again'))
  review(name('undone') + '-review', recognised(name('undone')), day(start + 1), 'easy')
  add(name('undone') + '-undo', day(start + 1, 1), { type: 'reviewUndone', reviewEventId: name('undone') + '-review' })
  if (version === 1) review(name('undone') + '-again', recognised(name('undone')), day(start + 1, 2), 'again')

  addNote(name('unlinked'), day(start), storm[0], storm[1], show('link removed'))
  const lemma = storm[0].split(' ')[1]!
  add(name('unlinked') + '-link', day(start, 1), { type: 'noteLinked', noteId: name('unlinked'), lexemeId: `fr:${lemma}:noun:m`, side: 'target', via: 'import' })
  add(name('unlinked') + '-unlink', day(start, 2), { type: 'noteUnlinked', noteId: name('unlinked') }, { parents: [name('unlinked') + '-link'] })

  addNote(name('grammar'), day(start), friend[0], friend[1], { ...show('recorded grammar'), grammar: { pos: 'noun', gender: version === 1 ? 'm' : 'f' } })
  addNote(name('tied'), day(start), uncle[0], uncle[1], show('two devices graded at the same moment'))
  review(name('tied') + '-review-a', recognised(name('tied')), day(start + 2), 'again')
  review(name('tied') + '-review-b', recognised(name('tied')), day(start + 2), 'good')
}
for (const [i, id] of ['grammar-v1', 'grammar-v2', 'edited-v1', 'edited-v2', 'unlinked-v1', 'unlinked-v2'].entries()) review(`${id}-review`, recognised(id), day(-10 + i), 'good')

// Links that are still in place, chosen by the person and by an import.
add('link-maison', day(-129, 700), { type: 'noteLinked', noteId: 'word-001', lexemeId: 'fr:maison:noun:f', side: 'target', via: 'person' }, { version: 1 })
add('link-haus', day(-9), { type: 'noteLinked', noteId: 'word-051', lexemeId: 'de:Haus:noun:n', side: 'target', via: 'person' })
add('link-buch', day(-9, 1), { type: 'noteLinked', noteId: 'word-052', lexemeId: 'de:Buch:noun:n', side: 'target', via: 'import' })

// Two devices edited one note from the same version. Both edits stay in history and the later one shows.
const shared = addNote('both-edited', day(-25), 'le bateau', 'ship', show('edited on two devices'))
add('both-edited-edit-a', day(-24), { type: 'noteEdited', note: { ...shared, meaning: 'boat' } }, { parents: ['both-edited-1-note'] })
add('both-edited-edit-b', day(-24, 5), { type: 'noteEdited', note: { ...shared, meaning: 'boat, ship' } }, { parents: ['both-edited-1-note'] })
review('both-edited-review', 'both-edited-recognition', day(-8), 'good')

// The clock moved back: added at 12:00, graded when the clock read 11:06.
addNote('clock-back', day(-15), 'une horloge', 'clock', show('graded after the clock moved back'))
review('clock-back-review-1', 'clock-back-recognition', day(-15, -54), 'good', { ordered: after(day(-15)) })
review('clock-back-review-2', 'clock-back-recognition', day(-13), 'good')

// Two devices again. The later place in history belongs to the earlier review.
addNote('reversed', day(-14), 'le miroir', 'mirror', show('two devices, places in history reversed'))
review('reversed-review-late-place', 'reversed-recognition', day(-12, -180), 'hard', { ordered: day(-12) })
review('reversed-review-early-place', 'reversed-recognition', day(-12, -120), 'good')

// Changes from a clock a year ahead. Neither may block grading any other card.
addNote('ahead-reviewed', day(-18), 'demain', 'tomorrow', show('last review a year ahead'))
review('ahead-reviewed-review-1', 'ahead-reviewed-recognition', day(-17), 'good')
review('ahead-reviewed-review-2', 'ahead-reviewed-recognition', day(365), 'good')
addNote('ahead-added', day(365, 1), 'le futur', 'future', show('added a year ahead'))

events.sort((a, b) => a.timestamp < b.timestamp ? -1 : a.timestamp > b.timestamp ? 1 : a.id < b.id ? -1 : 1)

// Settings: an older plain value, edits on two devices, and the choice between them.
const setting = (id: string, time: string, key: string, value: unknown, parents: string[], extra: object = {}) =>
  ({ id, timestamp: time, kind: 'entry', data: { format: 'setting-v1', key, value, parents, reportedAt: time, ...extra } })
const session = { size: 12, minimumNew: 5 }
const settingsHistory = {
  version: 1,
  records: [
    setting('setting-session-legacy', '0001-01-01T00:00:00.000Z', 'studySession', { size: 10, minimumNew: 5 }, [], { reportedAt: null }),
    setting('setting-session', day(-40), 'studySession', session, ['setting-session-legacy']),
    setting('setting-theme', day(-40), 'theme', 'light', [], { initial: true }),
    setting('setting-theme-a', day(-39), 'theme', 'dark', ['setting-theme']),
    setting('setting-theme-b', day(-38), 'theme', 'light', ['setting-theme']),
    { ...setting('setting-theme-choice', day(-37), 'theme', 'light', ['setting-theme-a', 'setting-theme-b'], { selected: 'setting-theme-b' }), kind: 'decision' },
  ],
}
const settings = {
  studySession: session,
  preferences: { activeLanguages: ['en', 'fr', 'de', 'it', 'es'], enabledCardTypes: ['recognition', 'production'], strictness: 'forgiving', theme: 'light' },
}

/** The published lexeme with this ID. */
function lexeme(id: string): Lexeme {
  const language = id.slice(0, 2)
  const { version } = JSON.parse(readFileSync(join(root, 'public/lexicon', language, 'manifest.json'), 'utf8')) as { version: string }
  const directory = join(root, 'public/lexicon', language, version)
  for (const file of readdirSync(directory)) {
    const found = (JSON.parse(readFileSync(join(directory, file), 'utf8')) as Lexeme[]).find(item => item.id === id)
    if (found) return found
  }
  throw new Error(`${id} is not in the lexicon`)
}
// An older version, so the app offers to refresh them.
const savedLexemes = ['fr:maison:noun:f', 'de:Haus:noun:n', 'de:Buch:noun:n'].map(id => ({ version: '2026-09-01', inLexicon: true, lexeme: lexeme(id) }))

const file = join(root, 'data/backups', `study-history-${date}.json`)
writeFileSync(file, JSON.stringify({ version: 2, events, settings, settingsHistory, savedLexemes }, null, 1) + '\n')
console.log(`${events.length} events written to ${file}`)
