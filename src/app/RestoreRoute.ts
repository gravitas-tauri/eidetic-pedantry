import { defineComponent, h, inject } from 'vue'
import RestorePage from '../modules/restore/RestorePage.vue'
import { readJsonBackup } from '../infra/importExport/json'
import { servicesKey } from './providers'

export default defineComponent({
  setup() {
    const services = inject(servicesKey)
    return () => services?.value && h(RestorePage, { services: services.value, read: readJsonBackup })
  },
})
