import { shallowReactive } from 'vue'
import type { Clock } from '../core/ports/Clock'
import type { IdGenerator } from '../core/ports/IdGenerator'
import type { Lifecycle } from '../core/ports/Lifecycle'
import type { SyncLock } from '../core/ports/SyncLock'
import type { SyncConnection } from '../core/ports/SyncRecords'
import type { Timers } from '../core/ports/Timers'
import type { Scheduler } from '../core/scheduler'
import type { MergeChoices } from '../core/sync'
import { authoriseAccount, type AuthoriseResult } from '../core/sync/access'
import { exchangeHistory } from '../core/sync/exchange'
import { createSyncTriggers, type SyncOutcome, type SyncTriggers } from '../core/sync/triggers'
import { createDriveSync } from '../infra/drive/driveSync'
import type { GoogleAccess } from '../infra/drive/googleAccess'
import { syncCodec } from '../infra/importExport/sync'
import type { IndexedDbStorage } from '../infra/storage/indexeddb'
import { reportError } from '../shared/reportError'

interface Options {
  readonly storage: Pick<IndexedDbStorage, 'syncRecords' | 'onLocalChange'>
  readonly scheduler: Scheduler
  readonly access: GoogleAccess
  /** Must cover every window that shares `storage`. */
  readonly lock: SyncLock
  readonly clock: Clock
  readonly ids: IdGenerator
  readonly timers: Timers
  readonly lifecycle: Lifecycle
  readonly online: () => boolean
  readonly fetch: typeof fetch
  /** Marks this configuration's copies in Drive. */
  readonly collection?: string
}

type ExchangeOutcome = Awaited<ReturnType<SyncTriggers['exchangeNow']>>
export type SyncQuestion = Extract<SyncOutcome, { kind: 'choices' }>

interface SyncState {
  /** As this window last saw it. */
  connection?: SyncConnection
  /** Connected, but without access when last checked. */
  paused: boolean
  /** The account has history that the person has neither agreed to add nor declined. */
  joinNeeded: boolean
  /** Disagreements that the person has not settled, as the latest exchange to reach them saw them. */
  question?: SyncQuestion
  exchanging: boolean
  /** Of this window's latest exchange, or `confirmed` if another window has confirmed a later one. */
  outcome?: SyncOutcome
  /** When any window of this store last confirmed an exchange, as this window last saw it. */
  lastConfirmedAt?: string
}

export interface SyncService extends Pick<SyncTriggers, 'exchangeNow' | 'sessionStarted' | 'sessionEnded'> {
  readonly state: Readonly<SyncState>
  /** Check the stored connection and access again. Either can change without notice. Contacts nobody. Rejects if local storage fails. */
  refresh(): Promise<void>
  /** Load what `connect` needs. This contacts Google, so call it only once the person opts in. */
  prepare(): Promise<boolean>
  /**
   * Connect an account, or renew access to the connected one, then start an exchange.
   * Call directly from a tap or click, with nothing awaited first. Rejects if local storage fails.
   */
  connect(options?: { readonly chooseAccount?: boolean }): Promise<AuthoriseResult>
  /** Abandon a pending `connect` and drop access. Its late answer is ignored. */
  cancelConnect(): void
  /** Agree to add the account's existing history, then exchange. Call while `state.joinNeeded`. */
  confirmJoin(): Promise<ExchangeOutcome>
  /** Disconnect instead. False if this store has already joined, so it stays connected. */
  declineJoin(): Promise<boolean>
  /**
   * Answer every part of `state.question`, then exchange. Nothing is kept for later: if the answers are
   * not stored, `state.question` stays, updated if it was out of date.
   */
  resolve(choices: MergeChoices): Promise<ExchangeOutcome>
  /** Start nothing more and drop access. An exchange under way still settles. */
  stop(): void
}

/** Connect this window's storage, lifecycle and Google access to the exchange. Contacts nobody until `prepare`. */
export async function createSyncService({
  storage, scheduler, access, lock, clock, ids, timers, lifecycle, online, fetch, collection,
}: Options): Promise<SyncService> {
  const records = storage.syncRecords
  const state = shallowReactive<SyncState>({ paused: false, joinNeeded: false, exchanging: false })
  /** The installation that agreed to join. An exchange from before the answer can still report the question. */
  let agreed: string | undefined
  /** When `state.outcome` was reported. */
  let outcomeAt = ''
  /** The answers being sent, and whether an exchange has started with them. */
  let answer: { readonly choices: MergeChoices; used: boolean } | undefined
  /** Receives the next outcome. */
  let nextOutcome: ((outcome: SyncOutcome) => void) | undefined

  function checkAccess() {
    state.paused = !!state.connection && !access.hasAccess(state.connection.accountId)
  }

  async function readConnection() {
    const stored = await records.read()
    const connection = stored?.connection
    if (connection?.installationId !== state.connection?.installationId) {
      state.joinNeeded = false
      state.outcome = state.question = undefined
    }
    state.connection = connection
    // Another window can answer the question.
    if (stored?.exchange.joined) state.joinNeeded = false
    const at = stored?.exchange.lastConfirmedAt
    state.lastConfirmedAt = at
    // Another window has succeeded since, so this window's failure is out of date.
    if (at !== undefined && state.outcome && state.outcome.kind !== 'confirmed' && at > outcomeAt) {
      state.outcome = { kind: 'confirmed', at }
      state.question = undefined
    }
    checkAccess()
  }

  function updateQuestion(outcome: SyncOutcome) {
    const { kind } = outcome
    if (kind === 'choices') state.question = outcome
    // These can end before the histories were compared. A commit has already closed the question.
    else if (kind !== 'unavailable' && kind !== 'incomplete' && kind !== 'discoveryProblem' && kind !== 'unconfirmed' && kind !== 'busy' && kind !== 'failed') state.question = undefined
    if (kind === 'joinUnconfirmed') state.joinNeeded = !!state.connection && state.connection.installationId !== agreed
    // These can end before the account's history was listed, so they say nothing about the question.
    else if (kind !== 'unavailable' && kind !== 'incomplete' && kind !== 'busy' && kind !== 'failed') state.joinNeeded = false
  }
  await readConnection()

  /** A merge is stored only once nothing is left to ask, even if publishing it then fails. */
  const commit: typeof records.commit = async (...args) => {
    const result = await records.commit(...args)
    if (result === 'committed') state.question = undefined
    return result
  }

  const triggers = createSyncTriggers({
    async exchange() {
      // `ready` has just found a connection.
      const connection = state.connection!
      state.exchanging = true
      if (answer) answer.used = true
      try {
        const result = await exchangeHistory({
          sync: createDriveSync({ ...connection, access, fetch, collection }),
          lock, records: { ...records, commit }, codec: syncCodec, scheduler, sources: { now: clock.now, generate: ids.generate },
        }, connection, answer?.choices)
        // Another window ended or replaced the connection.
        if (result.kind === 'disconnected') await readConnection()
        return result
      } finally {
        state.exchanging = false
        checkAccess()
      }
    },
    ready() {
      checkAccess()
      return !!state.connection && !state.paused && online()
    },
    clock, timers, lifecycle,
    onOutcome(outcome) {
      state.outcome = outcome
      outcomeAt = clock.now()
      if (outcome.kind === 'confirmed') state.lastConfirmedAt = outcome.at
      updateQuestion(outcome)
      nextOutcome?.(outcome)
      if (outcome.kind === 'failed') reportError('Exchange sync history', outcome.error)
    },
  })
  storage.onLocalChange(triggers.localChange)
  void triggers.exchangeNow()

  return {
    state,
    exchangeNow: triggers.exchangeNow,
    sessionStarted: triggers.sessionStarted,
    sessionEnded: triggers.sessionEnded,
    refresh: readConnection,
    prepare: access.prepare,
    cancelConnect: access.forget,
    async connect({ chooseAccount } = {}) {
      const result = await authoriseAccount(access, records, { connection: state.connection, chooseAccount })
      if (result.kind === 'connected' || result.kind === 'differentAccount' || result.kind === 'disconnected') await readConnection()
      if (result.kind === 'connected') void triggers.exchangeNow()
      return result
    },
    async confirmJoin() {
      const { connection } = state
      if (!connection || !await records.updateExchange(connection, current => ({ ...current, joined: true }))) {
        await readConnection()
        return { kind: 'disconnected' }
      }
      agreed = connection.installationId
      state.joinNeeded = false
      const outcome = await triggers.exchangeNow()
      // That may have joined an exchange which began before the answer was stored.
      return outcome.kind === 'joinUnconfirmed' ? triggers.exchangeNow() : outcome
    },
    async declineJoin() {
      const { connection } = state
      if (!connection) return true
      const declined = await records.declineJoin(connection)
      if (declined) access.forget()
      // If it had joined, another window answered the question.
      else state.joinNeeded = false
      await readConnection()
      return declined || !state.connection
    },
    async resolve(choices) {
      const sent = answer = { choices, used: false }
      try {
        let outcome = await triggers.exchangeNow()
        // That may have joined an exchange which began without the answers.
        if (!sent.used && outcome.kind !== 'notReady') outcome = await triggers.exchangeNow()
        // A failed exchange can be repeated at once, and that one can still store them.
        while (state.exchanging && state.question) outcome = await new Promise<SyncOutcome>(resolve => { nextOutcome = resolve })
        return outcome
      } finally {
        if (answer === sent) answer = nextOutcome = undefined
      }
    },
    stop() {
      triggers.stop()
      access.forget()
    },
  }
}
