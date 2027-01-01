import { languageName } from '../../core/model'
import type { Event, ReplayError, ReplayReason } from '../../core/events'
import { BackupFormatError, planRestore } from '../../core/restore'
import type { EventLocation, RestoreCheck, RestoreProblem, RestoreSource, SourceLocation } from '../../core/restore'
import type { Scheduler } from '../../core/scheduler'
import type { Storage } from '../../core/storage'

export interface RestoreServices {
  scheduler: Scheduler
  storage: Pick<Storage, 'lexiconStore' | 'readEvents' | 'readSettings' | 'readSettingsHistory' | 'readSettingsSnapshot' | 'restoreBackup'>
}

/** Parses backup text, throwing SyntaxError or BackupFormatError. */
export type BackupReader = (text: string) => RestoreSource

/** Decode strict UTF-8 and parse. A leading byte order mark is ignored. */
export function decodeBackup(bytes: Uint8Array, read: BackupReader): RestoreSource {
  return read(new TextDecoder('utf-8', { fatal: true }).decode(bytes))
}

export function count(n: number, noun: string): string {
  return `${n.toLocaleString('en-US')} ${noun}${n === 1 ? '' : 's'}`
}

export const settingNames: Record<string, string> = {
  activeLanguages: 'Active languages',
  enabledCardTypes: 'Card types',
  studySession: 'Study session',
  theme: 'Theme',
  strictness: 'Strictness',
}

export function describeSettingValue(value: unknown): string {
  if (value && typeof value === 'object' && 'size' in value && 'minimumNew' in value && Object.keys(value).length === 2) {
    return `${value.size} cards · minimum new cards: ${value.minimumNew}`
  }
  if (Array.isArray(value)) return value.join(', ')
  return typeof value === 'string' ? value : JSON.stringify(value)
}

/** E3 text for a decoding, JSON or format failure. */
export function describeFormatProblem(error: unknown): string {
  if (!(error instanceof BackupFormatError)) return 'The file is not valid JSON.'
  if (error.unsupportedVersion !== undefined) {
    return `Backup version ${error.unsupportedVersion} is not supported. It may come from a newer version of the app.`
  }
  if (error.path === 'duplicate key') return 'The backup repeats a field name.'
  const event = /^\$\.events\[(\d+)](.*)$/.exec(error.path)
  if (event) {
    const field = event[2]!.replace(/\[\d+]/g, '').split('.').filter(Boolean).join(' ')
    const position = `Event ${(Number(event[1]) + 1).toLocaleString('en-US')} of ${(error.eventCount ?? 0).toLocaleString('en-US')}`
    return field ? `${position} has an invalid ${field}.` : `${position} is invalid.`
  }
  const setting = /^\$\.settings\.([^.[]+)/.exec(error.path)
  if (setting) return `The setting ${setting[1]} has an invalid value.`
  return 'The backup is missing its events or settings, or has fields this app does not know.'
}

/** Read the device's data in order, then plan. Returns null once aborted. */
export async function checkBackup(services: RestoreServices, backup: RestoreSource, signal: AbortSignal): Promise<RestoreCheck | null> {
  const events = await services.storage.readEvents()
  if (signal.aborted) return null
  const snapshot = await services.storage.readSettingsSnapshot?.()
  const settings = snapshot?.settings ?? await services.storage.readSettings()
  if (signal.aborted) return null
  const settingsHistory = snapshot?.settingsHistory ?? await services.storage.readSettingsHistory()
  if (signal.aborted) return null
  const savedLexemes = await services.storage.lexiconStore?.savedLexemes() ?? []
  if (signal.aborted) return null
  return planRestore({ savedLexemes, events, settings, settingsHistory }, backup, services.scheduler)
}

const kinds: Record<Event['type'], string> = {
  noteAdded: 'note added',
  noteEdited: 'note edited',
  noteLinked: 'note linked',
  noteUnlinked: 'note unlinked',
  noteLinkDeclined: 'link declined',
  noteDeleted: 'note deleted',
  filterSaved: 'filter saved',
  filterDeleted: 'filter deleted',
  cardAdded: 'card added',
  formChoiceChanged: 'generated card choice',
  cardReviewed: 'review',
  reviewUndone: 'review undone',
  deckChanged: 'deck changed',
  deckDeleted: 'deck deleted',
}


function reasonText(reason: ReplayReason, source: 'backup' | 'combined', detail?: ReplayError['detail']): string {
  switch (reason) {
    case 'noteExists': return 'adds a note that already exists'
    case 'editMissingNote': return 'edits a note that does not exist'
    case 'deleteMissingNote': return 'deletes a note that does not exist'
    case 'reusedCardId': return `uses a card ID already used in the ${source === 'backup' ? 'backup' : 'combined history'}`
    case 'invalidCardAddition': return 'adds a duplicate or invalid card or refers to a missing note'
    case 'reviewMissingCard': return 'reviews a card that does not exist'
    case 'reviewTimeMismatch': return 'has a review time that differs from the event time'
    case 'reviewRejected': return 'is a review the scheduler cannot apply'
    case 'undoUnknownReview': return 'undoes a review that does not exist'
    case 'deleteDefaultDeck': return 'tries to delete Default'
    case 'deletePopulatedDeck': return 'deletes a deck that still contains notes'
    case 'deletedDeck': return 'refers to a deleted deck'
    case 'deleteMissingDeck': return 'deletes a deck that does not exist'
    case 'blankDeckName': return 'uses a blank deck name'
    case 'reservedDeckName': return 'uses a name reserved for Default'
    case 'renameDefaultDeck': return 'renames Default'
    case 'duplicateDeckName': return 'gives two live decks the same name'
    case 'invalidDeck': return 'has invalid deck languages or note ownership'
    case 'deckLanguageChange': {
      const name = (code: string) => languageName(code) ?? code
      return `changes a deck language from ${name(detail?.from ?? '')} to ${name(detail?.to ?? '')}`
    }
    case 'conflictingId': return 'has the same ID as another event with different contents'
    case 'invalidAncestry': return 'has invalid parent references or ordering'
    case 'invalidMetadata':
    case 'unknownType': return 'has an invalid ID, time or kind'
  }
}

const dateFormat = new Intl.DateTimeFormat(undefined, { dateStyle: 'long', timeStyle: 'short' })

function position(location: EventLocation): string {
  return `event ${(location.index + 1).toLocaleString('en-US')} of ${location.total.toLocaleString('en-US')}`
}

function describeEvent(location: EventLocation, full: boolean, withId = true): string {
  const id = full ? location.event.id : `${location.event.id.slice(0, 4)}…`
  return `${kinds[location.event.type]}, ${dateFormat.format(new Date(location.event.timestamp))}${withId ? `, ID ${id}` : ''}`
}

function located(where: string, location: EventLocation | undefined, full: boolean): string {
  return location ? `${where}, ${position(location)} (${describeEvent(location, full)})` : `${where}, an event`
}

export interface ProblemText {
  heading: string
  /** Short IDs, for the page. */
  report: string
  /** Full IDs, for Copy details. */
  details: string
}

/** E4–E6 text. Contains event kinds, times, positions and IDs, never note text or settings. */
export function describeProblem(problem: RestoreProblem): ProblemText {
  const write = (full: boolean) => {
    if (problem.kind === 'historyConflict') return 'The settings history contains incompatible records. Nothing was restored.'
    if (problem.kind === 'conflict') {
      const id = full ? problem.backup.event.id : `${problem.backup.event.id.slice(0, 4)}…`
      return `Event ID ${id} is ${position(problem.backup)} in the backup (${describeEvent(problem.backup, full, false)}) and ${position(problem.device)} on this device (${describeEvent(problem.device, full, false)}). Their contents differ.`
    }
    if (problem.kind === 'deletedNote') {
      const event = (location: SourceLocation) => `${position(location)} ${location.source === 'backup' ? 'in the backup' : 'on this device'} (${describeEvent(location, full)})`
      return `A note was deleted by ${event(problem.deletion)} and changed by ${event(problem.edit)}. Restoring cannot choose between them. Nothing was restored.`
    }
    const where = problem.kind === 'backup' || problem.backup ? 'In the backup' : 'On this device'
    return `${located(where, problem.backup ?? (problem.kind === 'combined' ? problem.device : undefined), full)}: ${reasonText(problem.reason, problem.kind, problem.detail)}.`
  }
  const heading = {
    backup: 'This backup cannot be restored because its history is inconsistent.',
    historyConflict: 'This backup contains conflicting settings history.',
    conflict: 'This backup conflicts with data on this device.',
    deletedNote: 'This backup conflicts with data on this device.',
    combined: 'This backup cannot be combined with the data on this device.',
  }[problem.kind]
  return { heading, report: write(false), details: `${heading}\n${write(true)}` }
}

/** E4 diagnostics: kinds and positions only, without IDs or content. */
export function diagnoseBackupProblem(problem: Extract<RestoreProblem, { kind: 'backup' }>): string {
  const where = problem.backup ? `${kinds[problem.backup.event.type]} at ${position(problem.backup)}` : 'unknown event'
  return `Backup cannot be rebuilt: ${problem.reason}, ${where}`
}
