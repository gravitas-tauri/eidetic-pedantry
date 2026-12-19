import { defineComponent, h, inject } from 'vue'
import BackupPage from '../modules/backup/BackupPage.vue'
import { readJsonBackup, writeJsonBackup } from '../infra/importExport/json'
import { deliverFile } from '../infra/platform/fileSink'
import { servicesKey } from './providers'

export default defineComponent({
  setup() {
    const services = inject(servicesKey)
    const codec = { read: readJsonBackup, write: writeJsonBackup }
    return () => services?.value && h(BackupPage, { services: services.value, codec, deliver: deliverFile })
  },
})
