import { defineComponent, h, inject } from 'vue'
import NoteEditPage from '../modules/note-edit/NoteEditPage.vue'
import { servicesKey } from './providers'

export default defineComponent({
  setup() {
    const services = inject(servicesKey)
    return () => h(NoteEditPage, { services: services?.value ?? null })
  },
})
