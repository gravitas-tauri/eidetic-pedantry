import { canonical } from '../log'
import { applySeparations } from './decks'
import type { Event } from './index'

/** Competing latest changes to one note, in replay order. A deletion can be one of them. */
export interface DivergentNote {
  readonly noteId: string
  readonly heads: readonly Event[]
}

/** Notes that the combination of `logs` leaves with different latest contents. `events` is that combination in replay order. */
export function divergentNotes(events: readonly Event[], logs: readonly (readonly Event[])[]): DivergentNote[] {
  const histories = new Map<string, Event[]>()
  for (const event of applySeparations(events)) {
    const id = event.type === 'noteAdded' || event.type === 'noteEdited' ? event.note.id
      : event.type === 'noteDeleted' ? event.noteId : undefined
    if (id === undefined) continue
    const history = histories.get(id)
    if (history) history.push(event)
    else histories.set(id, [event])
  }
  const sources = logs.map(log => new Set(log.map(event => event.id)))
  const result: DivergentNote[] = []
  for (const [noteId, changes] of histories) {
    const heads = noteHeads(changes, sources)
    const versions = new Set(heads.map(event => canonical('note' in event ? event.note : null)))
    if (versions.size > 1) result.push({ noteId, heads })
  }
  return result
}

/**
 * Explicit parents show what a change supersedes. Version 1 changes have none, so one supersedes
 * an earlier change only if every log holding it also holds the earlier change. Even then only
 * an explicit parent settles a deletion, as in replay, so that a decision cites every deletion.
 */
function noteHeads(changes: readonly Event[], sources: readonly ReadonlySet<string>[]): Event[] {
  const superseded = new Set<string>()
  changes.forEach((event, i) => {
    if (event.schemaVersion === 2) {
      for (const id of event.parentIds) superseded.add(id)
      return
    }
    const holders = sources.filter(ids => ids.has(event.id))
    for (const { id, type } of changes.slice(0, i)) {
      if (type === 'noteDeleted' && event.type !== 'noteAdded') continue
      if (holders.every(ids => ids.has(id))) superseded.add(id)
    }
  })
  return changes.filter(event => !superseded.has(event.id))
}

/**
 * The first deletion and edit that compete only because `logs` are combined.
 * A log that already holds both shows its note as deleted, so combining changes nothing for it.
 */
export function competingDeletion(events: readonly Event[], logs: readonly (readonly Event[])[]): { readonly deletion: Event; readonly edit: Event } | undefined {
  const sources = logs.map(log => new Set(log.map(event => event.id)))
  for (const { heads } of divergentNotes(events, logs)) {
    for (const deletion of heads) for (const edit of heads) {
      if (deletion.type === 'noteDeleted' && edit.type !== 'noteDeleted'
        && !sources.some(ids => ids.has(deletion.id) && ids.has(edit.id))) return { deletion, edit }
    }
  }
}
