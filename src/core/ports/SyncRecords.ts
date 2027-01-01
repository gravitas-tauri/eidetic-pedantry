import type { PortableHistory } from '../sync'
import type { SyncCopy } from './Sync'

/** This local store's identity and the one account it is bound to. */
export interface SyncConnection {
  readonly installationId: string
  readonly accountId: string
}

/** What a copy held, without the contents. Copies only ever gain records, so anything missing later was lost. */
export interface CopyContents {
  readonly eventIds: readonly string[]
  readonly settingsRecordIds: readonly string[]
  readonly settingKeys: readonly string[]
  readonly savedLexemes: readonly { readonly id: string; readonly version: string }[]
}

export interface ObservedCopy extends Pick<SyncCopy, 'id' | 'owner' | 'revision'> {
  readonly holds: CopyContents
}

export interface ExchangeRecord {
  /**
   * Set when the person confirms adding the account's existing history, or by the first commit.
   * Until then, existing copies are neither read nor merged.
   */
  readonly joined?: true
  /** The owned copy that later publications replace. Absent before the first one and after retirement. */
  readonly activeCopyId?: string
  /**
   * Every copy last seen in the collection, including retired ones. Record a copy only once the
   * local history includes it, so that later changes to its existing records conflict in a merge.
   */
  readonly observed: readonly ObservedCopy[]
  /** Recorded before sending. Without a target it creates a copy. */
  readonly pending?: { readonly publicationId: string; readonly targetId?: string }
  readonly lastConfirmedAt?: string
}

/** One consistent view of the connection and everything this store would contribute. */
export interface LocalCapture {
  readonly connection: SyncConnection
  readonly exchange: ExchangeRecord
  readonly history: PortableHistory
  /** Opaque. Changes with any stored part of `history`. */
  readonly marker: string
  /** Set if stored events were ever replaced or removed. A merge could undo that, so never exchange this history. */
  readonly repaired?: true
}

/** `repaired` means the same as in the capture. `changed` means the local history differs from the capture. Capture and merge again. */
export type CommitResult = 'committed' | 'changed' | 'disconnected' | 'repaired'

/** Local records shared by every window of one store. Never part of a portable history. */
export interface SyncRecords {
  /** Undefined until an account is connected. */
  read(): Promise<{ connection: SyncConnection; exchange: ExchangeRecord } | undefined>
  /**
   * Bind the account and generate the installation ID once. Returns the existing connection
   * unchanged if there is one, so compare its account before exchanging anything.
   */
  connect(accountId: string): Promise<SyncConnection>
  /**
   * Remove a connection that has not joined its collection, leaving the store as if it never connected.
   * False, with nothing removed, if it has joined or is not the current connection.
   */
  declineJoin(connection: SyncConnection): Promise<boolean>
  /** Replace the exchange record atomically. False means this is not the current connection. */
  updateExchange(connection: SyncConnection, update: (current: ExchangeRecord) => ExchangeRecord): Promise<boolean>
  /** Undefined until an account is connected. */
  capture(): Promise<LocalCapture | undefined>
  /**
   * Add what `merged` holds beyond the captured history and replace the exchange record, all or nothing.
   * `merged` must come from a validated plan that included the capture. Never removes local data.
   * Refuses a repaired store.
   */
  commit(captured: Pick<LocalCapture, 'connection' | 'marker'>, merged: PortableHistory, update: (current: ExchangeRecord) => ExchangeRecord): Promise<CommitResult>
}
