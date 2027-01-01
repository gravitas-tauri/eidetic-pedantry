import { vi } from 'vitest'
import { createDriveSync } from '../src/infra/drive/driveSync'
import { simulatedDrive, type Respond } from './simulated-drive'

export { driveError, type Respond } from './simulated-drive'

/** One account's app folder in tests that call the adapter directly. Override `fetch` to simulate faults. */
export function memoryDrive() {
  const { files, respond } = simulatedDrive()
  return {
    files,
    connect(installationId: string) {
      const access = {
        tokenFor: vi.fn((accountId: string): string | undefined => accountId === 'account' ? 'token-1' : undefined),
        discard: vi.fn(),
      }
      const fetch = vi.fn<Respond>(respond)
      const sync = createDriveSync({ accountId: 'account', installationId, access, fetch: fetch as typeof globalThis.fetch })
      return { sync, access, fetch, respond }
    },
  }
}
