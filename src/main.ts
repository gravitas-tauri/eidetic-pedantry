import { createApp } from 'vue'
import App from './App.vue'
import { registerPwa } from './app/pwa'
import { router } from './app/router'

createApp(App).use(router).mount('#app')
registerPwa()