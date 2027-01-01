export type LockOutcome<T> =
  | { readonly kind: 'ran'; readonly value: T }
  /** The action did not start. */
  | { readonly kind: 'busy' | 'exclusionUnavailable' }

/** Keeps exchanges of one local store from overlapping, across every window that shares it. */
export interface SyncLock {
  /** Run `action` alone, or return at once without running it. Releases when it settles and passes on its rejection. */
  tryRun<T>(action: () => Promise<T>): Promise<LockOutcome<T>>
}
