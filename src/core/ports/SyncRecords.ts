import type { SyncCopy } from './Sync'

/** This local store's identity and the one account it is bound to. */
export interface SyncConnection {
  readonly installationId: string
  readonly accountId: string
}

export interface ExchangeRecord {
  /** The owned copy that later publications replace. Absent before the first one and after retirement. */
  readonly activeCopyId?: string
  /** Every copy last seen in the collection, including retired ones. */
  readonly observed: readonly Pick<SyncCopy, 'id' | 'revision'>[]
  /** Recorded before sending. Without a target it creates a copy. */
  readonly pending?: { readonly publicationId: string; readonly targetId?: string }
  readonly lastConfirmedAt?: string
}

/** Local records shared by every window of one store. Never part of a portable history. */
export interface SyncRecords {
  /** Undefined until an account is connected. */
  read(): Promise<{ connection: SyncConnection; exchange: ExchangeRecord } | undefined>
  /**
   * Bind the account and generate the installation ID once. Returns the existing connection
   * unchanged if there is one, so compare its account before exchanging anything.
   */
  connect(accountId: string): Promise<SyncConnection>
  /** Replace the exchange record atomically. False means this is not the current connection. */
  updateExchange(connection: SyncConnection, update: (current: ExchangeRecord) => ExchangeRecord): Promise<boolean>
}
