import { defineComponent, h, inject } from 'vue'
import { LinkWords } from '../modules/lexicon'
import { servicesKey } from './providers'

export default defineComponent({
  setup() {
    const services = inject(servicesKey)
    return () => {
      const service = services?.value?.linking
      return service ? h(LinkWords, { service }) : h('p', 'Linking unavailable.')
    }
  },
})
