import type { Clock } from '../../core/ports/Clock'
import type { IdGenerator } from '../../core/ports/IdGenerator'

export const systemClock: Clock = {
  now: () => new Date().toISOString(),
}

/** Requires crypto.randomUUID, available in secure browser contexts. */
export const cryptoIdGenerator: IdGenerator = {
  generate: () => globalThis.crypto.randomUUID(),
}