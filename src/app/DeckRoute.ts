import { defineComponent, h, inject } from 'vue'
import { DeckPage } from '../modules/decks'
import { servicesKey } from './providers'

export default defineComponent({
  setup() {
    const services = inject(servicesKey)
    return () => services?.value && h(DeckPage, { services: services.value })
  },
})
