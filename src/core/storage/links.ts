import { reduceEvents, visibleLinkParent, type Event } from '../events'
import { languagePack, sameGrammar } from '../grammar'
import { grammarDecision, rerankCheck } from '../lexicon/decision'
import type { AutomaticLink, LinkWrite } from '../ports/LexiconStore'
import type { Scheduler } from '../scheduler'
import { nextTimestamp, prepareNoteEdit, sameNote, StaleNoteError, type ImportLexiconData } from './index'

export type LinkCommand = LinkWrite | { items: AutomaticLink[], now: string }

/** Run under the adapter's write lock. Stage every change before publishing any of them. */
export function prepareLinks(history: Event[], data: ImportLexiconData, command: LinkCommand, scheduler: Scheduler) {
  const state = reduceEvents(history, scheduler)
  const notes = new Map(state.notes.map(note => [note.id, note]))
  const packs = new Map(state.decks.map(deck => [deck.id, languagePack(deck.targetLanguageCode)]))
  const additions: Event[] = []
  const writes: ImportLexiconData = { checks: new Map(), saved: new Map() }
  if ('items' in command) {
    const { items, now } = command
    const timestamp = nextTimestamp(history, items[0]!.id, now)
    const parents = new Map<string, Event>()
    for (const event of history) {
      if (event.type !== 'noteUnlinked' && event.type !== 'noteLinkDeclined') continue
      const prior = parents.get(event.noteId)
      if (!prior || prior.timestamp < event.timestamp || (prior.timestamp === event.timestamp && prior.id < event.id)) parents.set(event.noteId, event)
    }
    for (const { id, note: expected, check } of items) {
      const note = notes.get(expected.id)
      if (!note || note.targetText !== expected.targetText || !sameGrammar(note.grammar, expected.grammar) ||
        (data.checks.get(note.id)?.version ?? '') > check.version) continue
      const pack = packs.get(note.deckId)
      if (!pack) continue
      const result = grammarDecision(pack, note, state.links.get(note.id), undefined, check)
      if (result.kind !== 'automatic' || (data.saved.get(result.word.id)?.version ?? '') > check.version) continue
      const parent = parents.get(note.id)
      additions.push({ id, type: 'noteLinked', noteId: note.id, timestamp, reportedAt: now, schemaVersion: 2,
        parentIds: parent ? [parent.id] : [], lexemeId: result.word.id, side: 'target', via: 'import' })
      writes.saved.set(result.word.id, { lexeme: result.word, version: check.version, inLexicon: true })
      writes.checks.set(note.id, check)
      notes.delete(note.id)
    }
  } else {
    const { event, expectedId, targetText, grammar, edit } = command
    const note = notes.get(event.noteId)
    if (!note || note.targetText !== targetText || !sameGrammar(note.grammar, grammar) ||
      state.links.get(note.id)?.id !== expectedId) return
    if (command.expectedNote && !sameNote(note, command.expectedNote)) return
    if (edit) {
      if (edit.expected.id !== note.id) return
      try {
        additions.push(prepareNoteEdit(history, edit.expected, edit.note, edit.id, event.timestamp, scheduler))
      } catch (error) {
        if (error instanceof StaleNoteError) return
        throw error
      }
    }
    if (command.editOnly) {
      if (!edit) return
      const pack = packs.get(note.deckId)
      const check = command.check ?? data.checks.get(note.id)
      if (pack && check && (data.checks.get(note.id)?.version ?? '') <= check.version) {
        writes.checks.set(note.id, rerankCheck(pack, edit.note, check))
      }
      return { additions, writes }
    }
    if (command.restoreLinkId) {
      // Undo may restore a removed entry. Verify the decision being undone
      // actually replaced it, without requiring the entry in today's dictionary.
      const current = state.links.get(note.id)
      const prior = history.find(item => item.id === command.restoreLinkId)
      if (current?.schemaVersion !== 2 || !current.parentIds.includes(command.restoreLinkId) ||
        prior?.type !== 'noteLinked' || prior.noteId !== note.id ||
        event.type !== 'noteLinked' || event.lexemeId !== prior.lexemeId) return
    } else if (event.type === 'noteLinked') {
      const current = data.checks.get(note.id)
      const check = command.check ?? current
      const word = check?.candidates?.find(item => item.id === event.lexemeId)
      const pack = packs.get(note.deckId)
      const source = command.check && edit ? { ...edit.note, grammar: edit.lookupGrammar } : note
      const input = pack?.clean(source.targetText, source.grammar)
      if (!word || !check || check.version !== command.version || (current?.version ?? '') > check.version ||
        (data.saved.get(word.id)?.version ?? '') > check.version || input?.kind !== 'word' ||
        JSON.stringify(input) !== JSON.stringify(check.cleanedText)) return
      writes.saved.set(word.id, { lexeme: word, version: check.version, inLexicon: true })
      if (edit && pack) writes.checks.set(note.id, rerankCheck(pack, edit.note, check))
      else if (command.check) writes.checks.set(note.id, check)
    }
    if ((event.type === 'noteUnlinked' || command.restoreLinkId) && edit && command.check) {
      const input = packs.get(note.deckId)?.clean(edit.note.targetText, edit.note.grammar)
      if (JSON.stringify(input) === JSON.stringify(command.check.cleanedText) &&
        (data.checks.get(note.id)?.version ?? '') <= command.check.version) writes.checks.set(note.id, command.check)
    }
    const timestamp = nextTimestamp([...history, ...additions], event.id, event.timestamp)
    additions.push({ ...event, timestamp, ...(event.schemaVersion === 2 && { parentIds: visibleLinkParent(history, note.id) }) })
  }
  if (additions.length) reduceEvents([...history, ...additions], scheduler)
  return { additions, writes }
}
