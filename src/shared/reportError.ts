/** Report a caught failure locally. Do not pass note contents as context. */
export function reportError(operation: string, error: unknown): void {
  console.error(`[${operation}]`, error)
}