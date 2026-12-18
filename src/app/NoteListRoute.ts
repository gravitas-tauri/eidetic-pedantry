import { defineComponent, h, inject } from 'vue'
import NoteListPage from '../modules/note-list/NoteListPage.vue'
import { servicesKey } from './providers'

export default defineComponent({
  setup() {
    const services = inject(servicesKey)
    return () => h(NoteListPage, { storage: services?.value?.storage ?? null })
  },
})