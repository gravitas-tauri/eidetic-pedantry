import { defineComponent, h, inject } from 'vue'
import NoteImportPage from '../modules/note-import/NoteImportPage.vue'
import { decodeNoteFile, readNoteFile } from '../infra/importExport/noteFile'
import { servicesKey } from './providers'

export default defineComponent({
  setup() {
    const services = inject(servicesKey)
    return () => h(NoteImportPage, { services: services?.value ?? null, decodeNoteFile, readNoteFile })
  },
})
