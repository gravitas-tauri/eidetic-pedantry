/** IDs and revisions are opaque. Multiple copies can share a name and even an owner. */
export interface SyncCopy {
  id: string
  owner: string
  name: string
  revision: string
}

type ReadResult<T> = { kind: 'ok'; value: T } | { kind: 'unavailable' | 'incomplete' }

/** An uncertain write may still take effect. Never retry it blindly. Any other failure wrote nothing. */
export type SyncWriteResult =
  | { kind: 'ok'; value: SyncCopy }
  /** `storageFull` means the person's provider account has no space left. */
  | { kind: 'unavailable' | 'rejected' | 'storageFull' | 'uncertain' }

/** Bound to one installation and one verified account's private collection. */
export interface Sync {
  /** Success includes every page, including copies from retired installations. */
  enumerate(): Promise<ReadResult<SyncCopy[]>>
  /** Report the revision of the contents actually read. */
  read(id: string): Promise<ReadResult<SyncCopy & { contents: string }>>
  create(name: string, contents: string): Promise<SyncWriteResult>
  /** Reject missing targets and copies belonging to another installation. */
  replace(id: string, contents: string): Promise<SyncWriteResult>
}
