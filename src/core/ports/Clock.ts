/** Supplies UTC ISO 8601 timestamps with millisecond precision. */
export interface Clock {
  now(): string
}