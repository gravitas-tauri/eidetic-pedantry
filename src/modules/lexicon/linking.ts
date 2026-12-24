import { computed, onScopeDispose, ref, shallowRef, watch } from 'vue'
import type { LinkEvent } from '../../core/events'
import { classOf, languagePack, matchesWord, type Lexeme } from '../../core/lexicon'
import { formChoices, type FormChoice } from '../../core/model/formCard'
import type { Card, Note } from '../../core/model'
import type { Clock } from '../../core/ports/Clock'
import type { IdGenerator } from '../../core/ports/IdGenerator'
import type { LexiconCheck, LexiconStore, SavedLexeme } from '../../core/ports/LexiconStore'
import type { Storage } from '../../core/storage'
import { reportError } from '../../shared/reportError'

export interface Linking {
  storage: Storage
  store: LexiconStore
  clock: Clock
  ids: IdGenerator
  background: { busy: boolean, check(): Promise<void> }
}

export interface Word {
  language: string
  note: Note
  decision?: LinkEvent
  check?: LexiconCheck
  linked?: Lexeme
  grammarSource?: Lexeme
  choices: FormChoice[]
  saved?: SavedLexeme
  warning?: 'missing' | 'removed' | 'mismatch'
  available: boolean
}

export function describe(word: Lexeme) {
  const field = classOf(word)
  const value = field && word[field.key]
  const label = field && value && field.choices[value]?.toLowerCase()
  const plural = word.forms.pl?.join(', ')
  return word.lemma + ': ' + (word.pos === 'adj' ? 'adjective' : word.pos)
    + (label ? ', ' + label : '') + (plural ? ' · plural ' + plural : '')
}

async function readWords({ storage, store }: Linking) {
  const [{ notes, decks, links, cards }, checks, saved] = await Promise.all([
    storage.readLibrary(), store.checks(), store.savedLexemes(),
  ])
  const rules = new Map(decks.map(deck => [deck.id, languagePack(deck.targetLanguageCode)]))
  const copies = new Map(saved.map(item => [item.lexeme.id, item]))
  const byNote = new Map<string, Card[]>()
  for (const card of cards) {
    if (!card.form) continue
    const group = byNote.get(card.noteId) ?? []
    group.push(card)
    byNote.set(card.noteId, group)
  }
  const words: Word[] = []
  for (const note of notes) {
    const pack = rules.get(note.deckId)
    const input = pack?.clean(note.targetText, note.grammar)
    const decision = links.get(note.id)
    const id = decision?.type === 'noteLinked' ? decision.lexemeId : undefined
    if (!pack || !input || (input.kind !== 'word' && !id)) continue
    const cached = checks.get(note.id)
    const check = cached && JSON.stringify(cached.cleanedText) === JSON.stringify(input) ? cached : undefined
    const copy = id && copies.get(id)
    const word: Word = {
      language: pack.code, note, decision, check,
      available: !decision || decision.type === 'noteUnlinked',
      choices: id ? formChoices(byNote.get(note.id) ?? [], note.id, id) : [],
    }
    if (id) {
      if (!copy) word.warning = 'missing'
      else {
        word.linked = copy.lexeme
        word.saved = copy
        if (input.kind === 'word' && matchesWord(copy.lexeme, pack, input)) word.grammarSource = copy.lexeme
        if (!copy.inLexicon) word.warning = 'removed'
        else if (!word.grammarSource) word.warning = 'mismatch'
      }
    }
    words.push(word)
  }
  return words
}

export function useWords(service: Linking, followChecks = true) {
  const words = shallowRef<Word[]>([])
  const loading = ref(true)
  const pending = ref(false)
  const error = ref('')
  const failed = ref(false)
  const suggestions = computed(() => words.value.filter(word => word.available && word.check?.candidates?.length))
  const flagged = computed(() => words.value.filter(word => word.warning))
  const unchecked = computed(() => words.value.filter(word => word.available &&
    (!word.check || (word.check.candidateIds.length && !word.check.candidates))).length)
  let generation = 0
  onScopeDispose(() => { generation++ })

  async function load() {
    const request = ++generation
    try {
      const result = await readWords(service)
      if (request !== generation) return
      words.value = result
      failed.value = false
    } catch (cause) {
      if (request === generation) {
        reportError('Read note links', cause)
        failed.value = true
      }
    } finally {
      if (request === generation) loading.value = false
    }
  }

  if (followChecks) watch(() => service.background.busy, busy => {
    if (!busy && !pending.value) void load()
  })

  async function save(word: Word, action: 'link' | 'decline' | 'unlink', lexemeId?: string) {
    if (pending.value) return
    pending.value = true
    error.value = ''
    try {
      const timestamp = service.clock.now()
      const base = { id: service.ids.generate(), timestamp, reportedAt: timestamp, schemaVersion: 2, parentIds: word.decision ? [word.decision.id] : [], noteId: word.note.id } as const
      const event: LinkEvent = action === 'link'
        ? { ...base, type: 'noteLinked', lexemeId: lexemeId!, side: 'target', via: 'person' }
        : { ...base, type: action === 'decline' ? 'noteLinkDeclined' : 'noteUnlinked' }
      const written = await service.store.writeLink({
        event, expectedId: word.decision?.id, targetText: word.note.targetText, grammar: word.note.grammar, version: word.check?.version,
      })
      if (written) return event
      await load()
      const current = words.value.find(item => item.note.id === word.note.id)
      error.value = 'This note or its link changed in another window. ' + stateLabel(current)
      return 'conflict'
    } catch (cause) {
      reportError('Save note link', cause)
      error.value = 'Could not save the link. Try again.'
    } finally {
      pending.value = false
    }
  }

  return { words, suggestions, flagged, unchecked, loading, pending, failed, error, load, save }
}

const warnings = {
  missing: 'Word not found in the lexicon.',
  removed: 'No longer in the lexicon.',
  mismatch: 'This no longer matches the target text.',
}

export function stateLabel(word?: Word) {
  if (!word) return 'Note no longer available for linking.'
  const event = word.decision
  if (event?.type === 'noteLinkDeclined') return 'Not linked. Suggestions are off for this note.'
  if (event?.type !== 'noteLinked') return 'Not linked.'
  return 'Linked to ' + (word.linked ? describe(word.linked) : event.lexemeId)
    + (event.via === 'import' ? ' · linked on import' : '') + (word.warning ? '. ' + warnings[word.warning] : '')
}
