import type { Sync, SyncCopy } from '../ports/Sync'
import type { CopyContents, ExchangeRecord, ObservedCopy, SyncConnection } from '../ports/SyncRecords'
import type { PortableHistory } from './index'

/** Validate one copy's contents and return who published it, and as which publication. Throws if they are unreadable or unsupported. */
export type DecodeCopy = (contents: string) => { readonly installationId: string; readonly publicationId: string; readonly payload: PortableHistory }

export interface DiscoveredCopy {
  /** The publication that wrote these contents. */
  readonly publicationId: string
  readonly history: PortableHistory
  /** Record this with the commit that adds `history` locally, never before. */
  readonly observed: ObservedCopy
}

export type DiscoveryProblem =
  /**
   * `missing`: an established copy is gone. `owner`: a copy names a different owner than before or
   * than its contents. `regressed`: a copy lost records or holds an older saved lexeme.
   */
  | { readonly kind: 'missing' | 'owner' | 'regressed'; readonly copyIds: readonly string[] }
  | { readonly kind: 'unreadable'; readonly copyId: string; readonly error: unknown }

export type Discovery =
  /** Every copy, in ID order. Empty only if no copy was ever established. */
  | { readonly kind: 'ok'; readonly copies: readonly DiscoveredCopy[] }
  /** `incomplete` means no stable, complete set was seen. Both can be retried later. */
  | { readonly kind: 'unavailable' | 'incomplete' }
  /** The collection already has copies and this connection has not joined it. None was read. */
  | { readonly kind: 'joinUnconfirmed' }
  | { readonly kind: 'problem'; readonly problem: DiscoveryProblem }

// One to find the copies, one to confirm them, and one more after rereading what changed.
const maxListings = 3

/**
 * Read every copy in the collection and check it against what this installation saw before.
 * Changes nothing. The histories still need a merge plan, which replays them.
 */
export async function discoverCopies(sync: Pick<Sync, 'enumerate' | 'read'>, decode: DecodeCopy, { installationId }: SyncConnection, exchange: ExchangeRecord): Promise<Discovery> {
  const owners = new Map(exchange.observed.map(copy => [copy.id, copy.owner]))
  // A copy can be published before anything about it is observed.
  if (exchange.activeCopyId !== undefined) owners.set(exchange.activeCopyId, installationId)

  const stable = await readStableSet(sync, [...owners.keys()], exchange.joined === true)
  if (stable.kind !== 'ok') return stable

  const known = new Map(exchange.observed.map(copy => [copy.id, copy.holds]))
  const copies: DiscoveredCopy[] = []
  const wrongOwner: string[] = []
  const regressed: string[] = []
  for (const { id, owner, revision, contents } of stable.value) {
    let decoded: ReturnType<DecodeCopy>
    try {
      decoded = decode(contents)
    } catch (error) {
      return { kind: 'problem', problem: { kind: 'unreadable', copyId: id, error } }
    }
    const holds = contentsOf(decoded.payload)
    const before = known.get(id)
    if (decoded.installationId !== owner || (owners.get(id) ?? owner) !== owner) wrongOwner.push(id)
    if (before && hasLost(before, holds)) regressed.push(id)
    copies.push({ publicationId: decoded.publicationId, history: decoded.payload, observed: { id, owner, revision, holds } })
  }
  if (wrongOwner.length) return { kind: 'problem', problem: { kind: 'owner', copyIds: wrongOwner } }
  if (regressed.length) return { kind: 'problem', problem: { kind: 'regressed', copyIds: regressed } }
  return { kind: 'ok', copies }
}

type ReadCopy = SyncCopy & { readonly contents: string }

/** Read until a listing agrees with everything read, so no copy changed or appeared in between. */
async function readStableSet(sync: Pick<Sync, 'enumerate' | 'read'>, established: readonly string[], joined: boolean): Promise<
  { kind: 'ok'; value: ReadCopy[] } | Exclude<Discovery, { kind: 'ok' }>
> {
  const held = new Map<string, ReadCopy>()
  for (let listings = 1; ; listings++) {
    const listing = await sync.enumerate()
    if (listing.kind !== 'ok') return listing
    if (!joined && listing.value.length) return { kind: 'joinUnconfirmed' }
    const ids = new Set(listing.value.map(copy => copy.id))
    const missing = established.filter(id => !ids.has(id))
    if (missing.length) return { kind: 'problem', problem: { kind: 'missing', copyIds: missing } }
    // A copy listed twice, or read and then not listed, means the pages do not describe one set.
    if (ids.size !== listing.value.length || [...held.keys()].some(id => !ids.has(id))) return { kind: 'incomplete' }

    const outdated = listing.value.filter(({ id, owner, revision }) => {
      const copy = held.get(id)
      return copy?.revision !== revision || copy.owner !== owner
    })
    // The first listing cannot confirm itself, except when there is nothing to read.
    if (!outdated.length) return { kind: 'ok', value: [...held.values()].sort((a, b) => a.id < b.id ? -1 : 1) }
    if (listings === maxListings) return { kind: 'incomplete' }

    const reads = await Promise.all(outdated.map(copy => sync.read(copy.id)))
    if (reads.some(read => read.kind === 'unavailable')) return { kind: 'unavailable' }
    // An incomplete read stays outdated, so the next listing decides whether to read it again.
    for (const read of reads) if (read.kind === 'ok') held.set(read.value.id, read.value)
  }
}

export function contentsOf({ events, settings, settingsHistory, savedLexemes }: PortableHistory): CopyContents {
  return {
    eventIds: events.map(event => event.id),
    settingsRecordIds: settingsHistory.records.map(record => record.id),
    settingKeys: Object.keys(settings),
    savedLexemes: savedLexemes.map(({ lexeme, version }) => ({ id: lexeme.id, version })),
  }
}

function hasLost(before: CopyContents, after: CopyContents): boolean {
  const lacks = (from: readonly string[], ids: readonly string[]) => {
    const present = new Set(from)
    return ids.some(id => !present.has(id))
  }
  const versions = new Map(after.savedLexemes.map(({ id, version }) => [id, version]))
  return lacks(after.eventIds, before.eventIds)
    || lacks(after.settingsRecordIds, before.settingsRecordIds)
    || lacks(after.settingKeys, before.settingKeys)
    || before.savedLexemes.some(({ id, version }) => {
      const current = versions.get(id)
      return current === undefined || current < version
    })
}
