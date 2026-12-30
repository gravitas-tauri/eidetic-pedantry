import { defineComponent, h, inject } from 'vue'
import { useRoute } from 'vue-router'
import { DeckPage } from '../modules/decks'
import { servicesKey } from './providers'

export default defineComponent({
  setup() {
    const route = useRoute()
    const services = inject(servicesKey)
    return () => services?.value && h(DeckPage, { key: route.path, deckId: route.params.deckId as string | undefined, services: services.value })
  },
})
