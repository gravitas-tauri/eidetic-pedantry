export type AccessResult =
  /** The provider confirmed this account. Nothing has been transferred. */
  | { readonly kind: 'granted'; readonly accountId: string }
  /** The person closed the provider's window, or a later request or `forget` replaced this one. */
  | { readonly kind: 'cancelled' }
  /** Permission was declined. */
  | { readonly kind: 'refused' }
  /** The browser did not open the provider's window. */
  | { readonly kind: 'blocked' }
  /** `prepare` has not succeeded yet. */
  | { readonly kind: 'notReady' }
  /** Permission was given, but the provider did not say for which account. */
  | { readonly kind: 'unverified' }
  | { readonly kind: 'unavailable' }

/** Permission to use the provider, held in memory for one verified account at a time. */
export interface SyncAccess {
  /** Load what `request` needs. This contacts the provider, so call it only once the person opts in. False if it failed. */
  prepare(): Promise<boolean>
  /**
   * Ask for permission. Call this directly from a tap or click, with nothing awaited first, or the browser
   * can block the window. A failed request leaves any earlier access in place.
   * Stays pending while the provider's window gives no answer. Call again or `forget` to abandon it.
   */
  request(options: { readonly chooseAccount: boolean }): Promise<AccessResult>
  /** False once access expires, is rejected or belongs to another account. Never contacts the provider. */
  hasAccess(accountId: string): boolean
  /** Drop access and abandon any pending request. The person's permission stays in their provider account. */
  forget(): void
}
