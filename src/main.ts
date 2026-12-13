import { createApp } from 'vue'
import App from './App.vue'
import { registerPwa } from './app/pwa'

createApp(App).mount('#app')
registerPwa()