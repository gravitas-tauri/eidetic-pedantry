import type { AccessResult, SyncAccess } from '../ports/SyncAccess'
import type { SyncConnection, SyncRecords } from '../ports/SyncRecords'

export type AuthoriseResult =
  | { readonly kind: 'connected'; readonly connection: SyncConnection }
  /** This store is bound to another account. The binding is unchanged. */
  | { readonly kind: 'differentAccount' }
  /** The connection being renewed was removed or replaced. */
  | { readonly kind: 'disconnected' }
  | Exclude<AccessResult, { readonly kind: 'granted' }>

interface Options {
  /** Renew this connection. Without it, bind the account the person picks. */
  readonly connection?: SyncConnection
  /** Let the person pick again when renewing, for example after `differentAccount`. */
  readonly chooseAccount?: boolean
}

/**
 * Get access and check its account against this store. Transfers no learning data.
 * Call directly from a tap or click, as for `SyncAccess.request`. Rejects if local storage fails.
 */
export async function authoriseAccount(
  access: Pick<SyncAccess, 'request'>, records: Pick<SyncRecords, 'read' | 'connect'>, { connection: expected, chooseAccount = !expected }: Options = {},
): Promise<AuthoriseResult> {
  // Awaiting storage before this could lose the tap that allows the window.
  const result = await access.request({ chooseAccount })
  if (result.kind !== 'granted') return result
  const connection = expected ? (await records.read())?.connection : await records.connect(result.accountId)
  if (!connection || (expected && connection.installationId !== expected.installationId)) return { kind: 'disconnected' }
  // Another window can bind a different account first. Access to this one is then useless to the connection.
  if (connection.accountId !== result.accountId) return { kind: 'differentAccount' }
  return { kind: 'connected', connection }
}
