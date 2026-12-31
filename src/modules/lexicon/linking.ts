import { computed, onScopeDispose, ref, shallowRef, watch } from 'vue'
import type { LinkEvent } from '../../core/events'
import { automaticMatch, grammarDecision, linkedWarning, remainingHints, rerankCheck } from '../../core/lexicon/decision'
import { classOf, languagePack, sameGrammar, type Lexeme } from '../../core/lexicon'
import type { Note } from '../../core/model'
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
  saved?: SavedLexeme
  review: boolean
  warning?: 'conflict' | 'missing' | 'removed' | 'mismatch'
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

export function libraryDetails(word: Lexeme) {
  const pos = { noun: 'n.', verb: 'v.', adj: 'adj.' }[word.pos]
  const gender = word.gender === 'mf' ? 'm./f.' : word.gender && `${word.gender}.`
  return `: ${pos}${gender ? `, ${gender}` : ''}`
}

export async function readWords({ storage, store }: Linking, library?: Awaited<ReturnType<Storage['readLibrary']>>) {
  const [{ notes, decks, links }, checks, saved] = await Promise.all([
    library ?? storage.readLibrary(), store.checks(), store.savedLexemes(),
  ])
  const rules = new Map(decks.map(deck => [deck.id, languagePack(deck.targetLanguageCode)]))
  const copies = new Map(saved.map(item => [item.lexeme.id, item]))
  const words: Word[] = []
  for (const note of notes) {
    const pack = rules.get(note.deckId)
    const input = pack?.clean(note.targetText, note.grammar)
    const decision = links.get(note.id)
    const id = decision?.type === 'noteLinked' ? decision.lexemeId : undefined
    if (!pack || !input || (input.kind !== 'word' && !id)) continue
    const cached = checks.get(note.id)
    const check = cached && JSON.stringify(cached.cleanedText) === JSON.stringify(input) ? cached : undefined
    const copy = id ? copies.get(id) : undefined
    const result = grammarDecision(pack, note, decision, copy, check)
    if (result.kind === 'not-a-word') continue
    const warning = 'warning' in result ? result.warning : undefined
    const word: Word = {
      language: pack.code, note, decision, check, warning, saved: copy, linked: copy?.lexeme,
      grammarSource: copy && linkedWarning(pack, note, copy.lexeme) !== 'mismatch' ? copy.lexeme : undefined,
      available: !id, review: result.review,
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
  const review = computed(() => words.value.filter(word => word.review))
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

  async function save(word: Word, action: 'link' | 'hint' | 'unlink', lexemeId?: string, restore?: Word, hints?: Note['grammar'], editOnly = false) {
    if (pending.value) return
    pending.value = true
    error.value = ''
    try {
      const timestamp = service.clock.now()
      const base = { id: service.ids.generate(), timestamp, reportedAt: timestamp, schemaVersion: 2, parentIds: word.decision ? [word.decision.id] : [], noteId: word.note.id } as const
      const pack = languagePack(word.language)!
      const note = { ...word.note }
      let check = restore?.check
      if (action === 'hint') {
        note.grammar = hints
        check = word.check && rerankCheck(pack, note, word.check)
        const match = word.available && check?.candidates &&
          JSON.stringify(check.cleanedText) === JSON.stringify(pack.clean(note.targetText, hints)) &&
          automaticMatch(pack, note.targetText, hints, check.candidates)
        if (match && match.kind === 'single') {
          action = 'link'
          lexemeId = match.word.id
        } else editOnly = true
      }
      const prior = restore?.decision
      // Editing hints expires an explicit unlink. Restore it after the hints so
      // the background check cannot immediately link the restored note.
      if (prior && prior.type !== 'noteLinked') editOnly = false
      const event: LinkEvent = prior?.type === 'noteLinked'
        ? { ...base, type: 'noteLinked', lexemeId: prior.lexemeId, side: 'target', via: prior.via }
        : action === 'link'
        ? { ...base, type: 'noteLinked', lexemeId: lexemeId!, side: 'target', via: 'person' }
        : { ...base, type: 'noteUnlinked' }
      const candidate = word.check?.candidates?.find(item => item.id === lexemeId)
      if (candidate) note.grammar = remainingHints(pack, note, candidate)
      if (restore) note.grammar = restore.note.grammar
      if (!note.grammar) delete note.grammar
      const edit = sameGrammar(note.grammar, word.note.grammar) ? undefined
        : { expected: word.note, note, id: service.ids.generate(), lookupGrammar: hints }
      const written = await service.store.writeLink({
        edit, editOnly, check, restoreLinkId: prior?.type === 'noteLinked' ? prior.id : undefined,
        event, expectedId: word.decision?.id, targetText: word.note.targetText, grammar: word.note.grammar, version: word.check?.version,
      })
      if (written) return { event: editOnly ? (word.available ? undefined : word.decision) : event, note, editOnly }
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

  return { words, review, unchecked, loading, pending, failed, error, load, save }
}

const warnings = {
  conflict: 'A saved hint conflicts with this word.',
  missing: 'Word not found in the lexicon.',
  removed: 'No longer in the lexicon.',
  mismatch: 'This no longer matches the target text.',
}

export function stateLabel(word?: Word) {
  if (!word) return 'Note no longer available for linking.'
  const event = word.decision
  if (event?.type !== 'noteLinked') return 'Not linked.'
  return 'Linked to ' + (word.linked ? describe(word.linked) : event.lexemeId)
    + (word.warning ? '. ' + warnings[word.warning] : '')
}
