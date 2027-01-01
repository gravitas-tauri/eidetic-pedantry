export interface Timers {
  /** Run `action` once after the delay. Returns a function that cancels it. */
  after(milliseconds: number, action: () => void): () => void
}
