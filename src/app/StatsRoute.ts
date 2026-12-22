import { defineComponent, h, inject } from 'vue'
import { StatsPage } from '../modules/stats'
import { servicesKey } from './providers'

export default defineComponent({
  setup() {
    const services = inject(servicesKey)
    return () => services?.value && h(StatsPage, { services: services.value })
  },
})
