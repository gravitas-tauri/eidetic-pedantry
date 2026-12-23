// Canonical UTC values sort chronologically as strings. A timestamp sorts
// after a legacy date on the same day, including at midnight.
export function validSourceDate(value: unknown): value is string {
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) &&
    validTimestamp(value + 'T00:00:00.000Z')
}

function validTimestamp(value: string) {
  const time = Date.parse(value)
  return Number.isFinite(time) && new Date(time).toISOString() === value
}

export function validLexiconVersion(value: unknown): value is string {
  return validSourceDate(value) || (typeof value === 'string' &&
    /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(value) && validTimestamp(value))
}

/** Preserve ordering and avoid colons in Windows paths. */
export function lexiconDirectory(version: string) {
  return version.replace(/:/g, '')
}
