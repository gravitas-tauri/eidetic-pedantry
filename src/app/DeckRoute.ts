import { defineComponent, h, inject } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import type { Note } from '../core/model'
import { DeckPage } from '../modules/decks'
import { servicesKey } from './providers'

export default defineComponent({
  setup() {
    const route = useRoute()
    const router = useRouter()
    const services = inject(servicesKey)

    /** `/library/decks/edit` is also the earlier Edit note address of a note with the ID `decks`. */
    function openEarlierNote(notes: readonly Note[]) {
      if (route.params.deckId !== 'edit' || !notes.some(note => note.id === 'decks')) return
      void router.replace({ name: 'note-edit', params: { noteId: 'decks' }, query: route.query })
    }

    return () => services?.value && h(DeckPage, {
      key: route.path, deckId: route.params.deckId as string | undefined, services: services.value, onMissing: openEarlierNote,
    })
  },
})
