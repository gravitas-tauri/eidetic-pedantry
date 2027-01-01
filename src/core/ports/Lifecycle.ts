/** Moments when the app should look for work from other devices. */
export interface Lifecycle {
  /** Calls back on each return to the foreground and each regained connection. Returns a function that stops this. */
  onResume(listener: () => void): () => void
}
