import type { DiscoveryProblem } from '../core/sync/discovery'
import type { CombineProblem, MergeProblem } from '../core/sync'
import type { SyncOutcome } from '../core/sync/triggers'

const kept = 'Your changes stay on this device.'
/** For problems that retrying alone cannot fix. An earlier attempt in the same exchange can have sent changes, so never claim otherwise. */
const blocked = `${kept} You can keep using the app, and sync checks again each time you return to it.`

const timeFormat = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' })

export function formatTime(at: string): string {
  return timeFormat.format(new Date(at))
}

export function lastSynced(at: string | undefined): string {
  return at === undefined ? 'Not synced yet.' : `Last synced ${formatTime(at)}.`
}

export const offlineMessage = `This device is offline. ${kept} They will sync once you are back online.`

/** What stopped an exchange and what to do next. Undefined once it is confirmed. */
export function describeFailure(outcome: SyncOutcome | undefined): string | undefined {
  if (!outcome) return `Syncing has not finished. ${kept}`
  switch (outcome.kind) {
    case 'confirmed': return undefined
    case 'unavailable': return `Google Drive could not be used. ${kept} Check your connection, then sync again.`
    case 'incomplete': return `Google Drive did not give a complete answer. ${kept} Sync again in a few minutes.`
    case 'rejected': return `Google Drive did not accept the copy from this device. ${kept} Sync again later.`
    case 'storageFull': return `Your Google storage is full. ${kept} Free some space in your Google account, then sync again.`
    case 'unconfirmed': return `Could not confirm that Google Drive has everything. ${kept} Sync again to check.`
    case 'busy': return `Another window was already syncing, so this one did not start. ${kept} Try again once it has finished.`
    case 'failed': return 'Sync could not read or save the data on this device. Changes you already saved stay here. Reload the app, then sync again.'
    case 'exclusionUnavailable': return `Sync is unavailable in this browser because it cannot stop two windows from syncing at once. ${kept} Everything else still works.`
    case 'repaired': return `Sync is blocked because local data was repaired, and merging could undo the repair. ${kept} Everything else still works.`
    case 'choices': return `Your devices disagree about a setting or a note. ${blocked}`
    case 'joinUnconfirmed': return `The existing history has not been added to this device yet. ${kept} Sync again to add it.`
    case 'disconnected': return `The connection changed in another window. ${kept} Sync again.`
    case 'discoveryProblem': return describeDiscovery(outcome.problem)
    case 'mergeProblem': return describeMerge(outcome.problem)
  }
}

function describeDiscovery({ kind }: DiscoveryProblem): string {
  const what = {
    missing: 'A copy of your history is missing from Google Drive.',
    regressed: 'A copy in Google Drive has lost some of your history.',
    owner: 'A copy in Google Drive does not match the device that made it.',
    unreadable: 'A copy in Google Drive cannot be read. Another device may have a newer version of the app.',
  }[kind]
  return `${what} Sync stopped to protect your history. ${blocked}${kind === 'unreadable' ? ' Update the app, then sync again.' : ''}`
}

function describeMerge(problem: MergeProblem): string {
  switch (problem.kind) {
    case 'events': return `${describeEvents(problem.problem)} ${blocked}`
    case 'savedLexemes': return `Two copies of the same saved dictionary entry disagree. ${blocked}`
    case 'opaqueSettings': return `Your devices disagree about a setting that this version of the app does not recognise. ${blocked}`
    case 'settingsHistory': return `${problem.sources.includes(0) ? 'The settings history on this device' : 'A settings history in Google Drive'} has a problem. ${blocked}`
  }
}

function describeEvents(problem: CombineProblem): string {
  switch (problem.kind) {
    case 'source': return problem.source === 0
      ? 'The history on this device has a problem.'
      : 'A copy of your history in Google Drive has a problem.'
    case 'conflict': return 'Two copies of your history disagree about the same event.'
    case 'combined': return 'The history on this device and in Google Drive cannot be combined.'
    case 'divergentNotes': {
      // Only a deletion leaves the person without a choice.
      const deleted = problem.notes.filter(({ heads }) => heads.some(event => event.type === 'noteDeleted'))
      const names = deleted.flatMap(({ heads }) => {
        const named = heads.find(event => 'note' in event)
        return named && 'note' in named ? [`“${named.note.targetText}”`] : []
      })
      const list = names.length ? `: ${names.slice(0, 3).join(', ')}${names.length > 3 ? ` and ${names.length - 3} more` : ''}` : ''
      return `A note was deleted on one device and changed on another${list}. The app cannot combine these yet, so both are kept.`
    }
  }
}
