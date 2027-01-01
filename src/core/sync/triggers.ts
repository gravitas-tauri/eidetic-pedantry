import type { Clock } from '../ports/Clock'
import type { Lifecycle } from '../ports/Lifecycle'
import type { Timers } from '../ports/Timers'
import type { ExchangeResult } from './exchange'

const quietDelay = 30_000
const longestDelay = 5 * 60_000

export type SyncOutcome =
  | ExchangeResult
  /** The exchange rejected, for example because local storage failed or was removed. */
  | { readonly kind: 'failed'; readonly error: unknown }

interface Options {
  readonly exchange: () => Promise<ExchangeResult>
  /** True while this store is connected, online and has access. Must not contact the provider. */
  readonly ready: () => boolean
  /** The clock that the exchange uses for its confirmation time. */
  readonly clock: Clock
  readonly timers: Timers
  readonly lifecycle: Lifecycle
  /** Receives the outcome of every exchange, whatever started it. */
  readonly onOutcome: (outcome: SyncOutcome) => void
}

export interface SyncTriggers {
  /**
   * Exchange at once, or join the exchange under way and receive its outcome. Never rejects.
   * Call on opening the app, regaining access and `Sync now`. `notReady` means nothing started.
   */
  exchangeNow(): Promise<SyncOutcome | { readonly kind: 'notReady' }>
  /** Call after each local write commits, in a session or not. Leave out what an exchange added. */
  localChange(): void
  sessionStarted(): void
  /** Call once the session's last write has finished, however the session ended. */
  sessionEnded(): void
  /** Start nothing more and report nothing more. An exchange under way still settles. */
  stop(): void
}

/** Decides when this window exchanges. Contacts nobody while idle and never overlaps its own exchanges. */
export function createSyncTriggers({ exchange, ready, clock, timers, lifecycle, onOutcome }: Options): SyncTriggers {
  /** When the latest change not known to be exchanged was reported. */
  let pendingSince: string | undefined
  let cancelQuiet: (() => void) | undefined
  let cancelLongest: (() => void) | undefined
  let inSession = false
  let needsPerson = false
  let stopped = false
  let running: Promise<SyncOutcome> | undefined
  /** A change was reported during the exchange under way. */
  let changedMeanwhile = false
  /** A trigger arrived after such a change. */
  let requestedMeanwhile = false
  /** The app returned, reconnected or was asked to exchange during the exchange under way. */
  let resumedMeanwhile = false

  function cancelTimers() {
    cancelQuiet?.()
    cancelLongest?.()
    cancelQuiet = cancelLongest = undefined
  }

  async function attempt(): Promise<SyncOutcome> {
    try {
      return await exchange()
    } catch (error) {
      return { kind: 'failed', error }
    }
  }

  async function run(followUp: boolean): Promise<SyncOutcome> {
    const outcome = await attempt()
    running = undefined
    if (stopped) return outcome
    if (outcome.kind === 'confirmed' && pendingSince !== undefined && pendingSince < outcome.at) pendingSince = undefined
    needsPerson = onlyPersonCanResolve(outcome)
    if (pendingSince === undefined || needsPerson) cancelTimers()
    else if (outcome.kind !== 'busy' && outcome.kind !== 'failed'
      && (requestedMeanwhile || (changedMeanwhile && !inSession && !followUp))) start(true)
    // The transfer may have been cut off before the app returned, so its failure says nothing about now.
    if (resumedMeanwhile && mayRecover(outcome)) start(true)
    onOutcome(outcome)
    return outcome
  }

  function start(followUp = false): Promise<SyncOutcome> | undefined {
    if (stopped) return undefined
    if (running) {
      requestedMeanwhile ||= changedMeanwhile
      return running
    }
    cancelTimers()
    if (!ready()) return undefined
    changedMeanwhile = requestedMeanwhile = resumedMeanwhile = false
    running = run(followUp)
    return running
  }

  function resume() {
    if (running) resumedMeanwhile = true
    return start()
  }

  const stopListening = lifecycle.onResume(() => { void resume() })

  return {
    async exchangeNow() {
      return await resume() ?? { kind: 'notReady' }
    },
    localChange() {
      if (stopped) return
      pendingSince = clock.now()
      if (running) changedMeanwhile = true
      if (inSession || needsPerson) return
      cancelQuiet?.()
      cancelQuiet = timers.after(quietDelay, () => {
        cancelQuiet = undefined
        void start()
      })
      cancelLongest ??= timers.after(longestDelay, () => {
        cancelLongest = undefined
        void start()
      })
    },
    sessionStarted() {
      inSession = true
      cancelTimers()
    },
    sessionEnded() {
      if (!inSession) return
      inSession = false
      if (pendingSince !== undefined && !needsPerson) void start()
    },
    stop() {
      stopped = true
      cancelTimers()
      stopListening()
    },
  }
}

function mayRecover({ kind }: SyncOutcome): boolean {
  return kind === 'unavailable' || kind === 'incomplete' || kind === 'unconfirmed'
}

/** Exchanging more local changes cannot help until someone acts, here or on another device. */
function onlyPersonCanResolve({ kind }: SyncOutcome): boolean {
  switch (kind) {
    case 'choices':
    case 'joinUnconfirmed':
    case 'discoveryProblem':
    case 'mergeProblem':
    case 'repaired':
    case 'disconnected':
    case 'exclusionUnavailable':
      return true
    default:
      return false
  }
}
