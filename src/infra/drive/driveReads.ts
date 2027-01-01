import type { Sync, SyncCopy } from '../../core/ports/Sync'
import {
  contentsTimeout, createDriveFiles, fileFields, filesUrl, fileUrl, incomplete, isObject, isText,
  metadataTimeout, parseObject, toCopy, unavailable, type DriveOptions,
} from './driveFiles'

/** Read one account's sync collection in Drive's hidden app folder. Revisions are Drive's file versions. */
export function createDriveReads(options: DriveOptions): Pick<Sync, 'enumerate' | 'read'> {
  const { get, isInCollection, readMetadata } = createDriveFiles(options)

  return {
    async enumerate() {
      const copies: SyncCopy[] = []
      const seen = new Set<string>()
      let pageToken: string | undefined
      for (;;) {
        const query = new URLSearchParams({
          spaces: 'appDataFolder', pageSize: '1000', fields: `nextPageToken,incompleteSearch,files(${fileFields})`,
        })
        if (pageToken !== undefined) query.set('pageToken', pageToken)
        const response = await get(`${filesUrl}?${query}`, metadataTimeout)
        if (response.kind === 'notFound') return unavailable
        if (response.kind !== 'ok') return response

        const page = parseObject(response.value)
        if (!page || !Array.isArray(page.files) || page.incompleteSearch === true) return incomplete
        for (const file of page.files as unknown[]) {
          if (!isObject(file)) return incomplete
          if (!isInCollection(file)) continue
          const copy = toCopy(file)
          // Leaving it out would hide part of the history.
          if (!copy) return incomplete
          copies.push(copy)
        }

        const next = page.nextPageToken
        if (next === undefined) return { kind: 'ok', value: copies }
        // A repeated token would never reach the last page.
        if (!isText(next) || seen.has(next)) return incomplete
        seen.add(next)
        pageToken = next
      }
    },

    async read(id) {
      const before = await readMetadata(id)
      if (before.kind !== 'ok') return before
      const contents = await get(`${fileUrl(id)}?alt=media`, contentsTimeout)
      if (contents.kind === 'notFound') return incomplete
      if (contents.kind !== 'ok') return contents
      const after = await readMetadata(id)
      if (after.kind !== 'ok') return after
      // Otherwise the contents could belong to either version.
      if (after.value.id !== id || before.value.revision !== after.value.revision) return incomplete
      return { kind: 'ok', value: { ...after.value, contents: contents.value } }
    },
  }
}
