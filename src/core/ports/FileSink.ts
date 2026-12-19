/** A successful handoff does not confirm that the device saved the file. */
export type FileSink = (file: {
  name: string
  mime: string
  bytes: Uint8Array<ArrayBuffer>
}) => Promise<'sent' | 'cancelled'>
