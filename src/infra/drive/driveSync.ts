import type { Sync } from '../../core/ports/Sync'
import { createDriveReads } from './driveReads'
import { createDriveWrites, type DriveWriteOptions } from './driveWrites'

/** One installation's view of one account's sync collection. */
export function createDriveSync(options: DriveWriteOptions): Sync {
  return { ...createDriveReads(options), ...createDriveWrites(options) }
}
