import type { Sync, SyncCopy } from '../ports/Sync'
import type { SyncLock } from '../ports/SyncLock'
import type { ExchangeRecord, LocalCapture, ObservedCopy, SyncConnection, SyncRecords } from '../ports/SyncRecords'
import type { Scheduler } from '../scheduler'
import type { Conflict, Sources } from '../storage/history'
import { contentsOf, discoverCopies, type DecodeCopy, type DiscoveredCopy, type DiscoveryProblem } from './discovery'
import { planMerge, type MergeProblem, type PortableHistory, type SettingChoices } from './index'

export interface CopyCodec {
  readonly decode: DecodeCopy
  /** Canonical, so the same history and IDs always give the same text. Throws on unsupported data. */
  encode(ids: { readonly installationId: string; readonly publicationId: string }, history: PortableHistory): string
}

export interface ExchangeServices {
  /** Must be bound to the connection being exchanged. */
  readonly sync: Sync
  /** Must cover every window that shares `records`. */
  readonly lock: SyncLock
  readonly records: Pick<SyncRecords, 'capture' | 'commit' | 'updateExchange'>
  readonly codec: CopyCodec
  readonly scheduler: Scheduler
  readonly sources: Sources
}

export type ExchangeResult =
  /** This store and its own copy held the same merged history at the final checks. */
  | { readonly kind: 'confirmed'; readonly at: string }
  /** Nothing from this attempt was written. Exchange again with the choices. */
  | { readonly kind: 'choices'; readonly basis: string; readonly conflicts: readonly Conflict[] }
  /**
   * The account already has history that this store has not agreed to add. Nothing was read or written.
   * Record `joined` and exchange again, or decline the join.
   */
  | { readonly kind: 'joinUnconfirmed' }
  | { readonly kind: 'discoveryProblem'; readonly problem: DiscoveryProblem }
  /** Source 0 in the problem is this store. Source n is `copyIds[n - 1]`. */
  | { readonly kind: 'mergeProblem'; readonly problem: MergeProblem; readonly copyIds: readonly string[] }
  /** The provider could not be used, gave no complete answer or refused the publication. */
  | { readonly kind: 'unavailable' | 'incomplete' | 'rejected' }
  /** The provider account has no space for the publication. Additions to this store were kept. */
  | { readonly kind: 'storageFull' }
  /** Histories kept changing, or a publication may not have taken effect. The next exchange recovers it. */
  | { readonly kind: 'unconfirmed' }
  /** The store is no longer bound to this connection. */
  | { readonly kind: 'disconnected' }
  /** Local events were repaired, and a merge could undo that. Nothing more was added locally. Retrying cannot help. */
  | { readonly kind: 'repaired' }
  /** Another exchange of this store is running. This one did nothing. */
  | { readonly kind: 'busy' }
  /** This browser cannot prevent overlapping exchanges, so none was started. */
  | { readonly kind: 'exclusionUnavailable' }

const maxAttempts = 2
const copyName = 'history.json'

/**
 * Merge every copy into this store, publish the result to its own copy if that differs, and verify both.
 * Local additions and verified publications survive any later failure.
 * First settles a publication that an earlier exchange left pending.
 * Rejects if local storage fails or the local history cannot be encoded. Once the store is removed or closed,
 * the next local step rejects, so nothing more is uploaded. A provider failure can still end the exchange
 * with an ordinary result first, so rejection is not a signal of removal.
 * Never waits for, or overlaps, another exchange of this store.
 */
export async function exchangeHistory(services: ExchangeServices, connection: SyncConnection, choices?: SettingChoices): Promise<ExchangeResult> {
  const outcome = await services.lock.tryRun(() => exchangeAlone(services, connection, choices))
  return outcome.kind === 'ran' ? outcome.value : outcome
}

async function exchangeAlone(services: ExchangeServices, connection: SyncConnection, choices?: SettingChoices): Promise<ExchangeResult> {
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    const result = await attemptExchange(services, connection, choices)
    if (result !== 'changed') return result
  }
  return { kind: 'unconfirmed' }
}

/** `changed` means either side moved on, so the merge must start again. */
async function attemptExchange(services: ExchangeServices, connection: SyncConnection, choices?: SettingChoices): Promise<ExchangeResult | 'changed'> {
  const { sync, records, codec, scheduler, sources } = services
  const captured = await records.capture()
  if (!isBoundTo(captured, connection)) return { kind: 'disconnected' }
  if (captured.repaired) return { kind: 'repaired' }

  const discovery = await discoverCopies(sync, codec.decode, connection, captured.exchange)
  if (discovery.kind === 'problem') return { kind: 'discoveryProblem', problem: discovery.problem }
  if (discovery.kind !== 'ok') return discovery
  const { copies } = discovery

  const plan = planMerge([captured.history, ...copies.map(copy => copy.history)], scheduler, sources, choices)
  if (plan.kind === 'problem') return { kind: 'mergeProblem', problem: plan.problem, copyIds: copies.map(copy => copy.observed.id) }
  if (plan.kind !== 'ready') return plan
  const merged = plan.history

  const publicationId = sources.generate()
  const encode = (history: PortableHistory) => codec.encode({ installationId: connection.installationId, publicationId }, history)
  const contents = encode(merged)
  const targetId = writableCopy(captured.exchange, copies, connection)
  const publishes = needsPublication(copies, targetId, merged, history => encode(history) === contents)

  const observed = copies.map(copy => copy.observed)
  const committed = await records.commit(captured, merged, current => ({
    ...current, joined: true, observed, activeCopyId: targetId,
    pending: publishes ? { publicationId, ...(targetId !== undefined && { targetId }) } : undefined,
  }))
  if (committed !== 'committed') return committed === 'changed' ? committed : { kind: committed }

  let expected: readonly ObservedCopy[] = observed
  if (publishes) {
    const published = await publish(services, connection, targetId, contents)
    if (published.kind !== 'ok') return published
    const { id, owner, revision } = published.value
    expected = [...observed.filter(copy => copy.id !== id), { id, owner, revision, holds: contentsOf(merged) }]
    const settled = await records.updateExchange(connection, current => ({ ...current, activeCopyId: id, observed: expected, pending: undefined }))
    if (!settled) return { kind: 'disconnected' }
  }

  const listing = await sync.enumerate()
  if (listing.kind !== 'ok') return listing
  if (!sameCopies(listing.value, expected)) return 'changed'

  const final = await records.capture()
  if (!isBoundTo(final, connection)) return { kind: 'disconnected' }
  // A repair can restore damaged records, which cannot be encoded.
  if (final.repaired) return { kind: 'repaired' }
  if (encode(final.history) !== contents) return 'changed'
  const at = sources.now()
  // Nothing is left to add. The commit only proves that nothing changed since the capture.
  const confirmed = await records.commit(final, merged, current => ({ ...current, lastConfirmedAt: at }))
  if (confirmed === 'changed') return confirmed
  return confirmed === 'committed' ? { kind: 'confirmed', at } : { kind: confirmed }
}

/**
 * The owned copy that is safe to replace, after settling any pending publication.
 * If that publication is visible, it has taken effect and its copy can be used. Otherwise it may still
 * arrive and overwrite its target, so nothing newer may go there and the next publication creates a copy.
 */
function writableCopy({ activeCopyId, pending }: ExchangeRecord, copies: readonly DiscoveredCopy[], { installationId }: SyncConnection): string | undefined {
  if (!pending) return activeCopyId
  return copies.find(({ publicationId, observed }) => publicationId === pending.publicationId
    && observed.owner === installationId && (pending.targetId ?? observed.id) === observed.id)?.observed.id
}

/** Write the copy and read it back. Leaves the pending record in place unless the write certainly did nothing. */
async function publish({ sync, records }: ExchangeServices, connection: SyncConnection, targetId: string | undefined, contents: string): Promise<
  { kind: 'ok'; value: SyncCopy } | ExchangeResult
> {
  const written = targetId === undefined ? await sync.create(copyName, contents) : await sync.replace(targetId, contents)
  if (written.kind === 'uncertain') return { kind: 'unconfirmed' }
  if (written.kind !== 'ok') {
    const cleared = await records.updateExchange(connection, current => ({ ...current, pending: undefined }))
    return { kind: cleared ? written.kind : 'disconnected' }
  }
  const read = await sync.read(written.value.id)
  if (read.kind !== 'ok') return read
  const matches = read.value.id === written.value.id && read.value.owner === connection.installationId && read.value.contents === contents
  return matches ? read : { kind: 'unconfirmed' }
}

function isBoundTo(captured: LocalCapture | undefined, { installationId, accountId }: SyncConnection): captured is LocalCapture {
  return captured?.connection.installationId === installationId && captured.connection.accountId === accountId
}

function needsPublication(copies: readonly DiscoveredCopy[], targetId: string | undefined, merged: PortableHistory, matches: (history: PortableHistory) => boolean): boolean {
  const own = copies.find(copy => copy.observed.id === targetId)
  if (own) return !matches(own.history)
  return [merged.events, merged.settingsHistory.records, merged.savedLexemes, Object.keys(merged.settings)].some(items => items.length > 0)
}

function sameCopies(listed: readonly SyncCopy[], expected: readonly ObservedCopy[]): boolean {
  const copies = new Map(expected.map(copy => [copy.id, copy]))
  return listed.length === expected.length && new Set(listed.map(copy => copy.id)).size === listed.length
    && listed.every(({ id, owner, revision }) => copies.get(id)?.revision === revision && copies.get(id)?.owner === owner)
}
