<script setup lang="ts">
/* global __BUILD_TIMESTAMP__ */
import { onMounted, provide, shallowRef } from 'vue'
import { pwaState, reloadForUpdate } from './app/pwa'
import { createServices, servicesKey } from './app/providers'
import type { Services } from './app/providers'

const buildTimestamp = __BUILD_TIMESTAMP__
const services = shallowRef<Services | null>(null)
const storageError = shallowRef(false)
provide(servicesKey, services)

onMounted(async () => {
  try {
    services.value = await createServices()
  } catch {
    storageError.value = true
  }
})
</script>

<template>
  <main>
    <h1>Eidetic Pedantry</h1>
    <div
      v-if="pwaState.updateAvailable"
      class="notice"
      role="status"
    >
      <p>A new version is available. Save your work before reloading.</p>
      <button
        type="button"
        :aria-disabled="pwaState.updating"
        @click="reloadForUpdate"
      >
        {{ pwaState.updating ? 'Updating…' : 'Reload to update' }}
      </button>
    </div>
    <p
      v-if="pwaState.error"
      role="alert"
    >
      {{ pwaState.error }}
    </p>
    <p
      v-if="storageError"
      role="alert"
    >
      Local storage could not be opened. Check your browser settings and reload to try again.
    </p>
    <p
      v-else-if="!services"
      role="status"
    >
      Opening local storage…
    </p>
    <RouterView v-else />
    <p>Build: <time :datetime="buildTimestamp">{{ buildTimestamp }}</time></p>
  </main>
</template>

<style>
body { margin: 0; background: #faf8f3; color: #243330; font-family: system-ui, sans-serif; }
main { max-width: 42rem; margin: 0 auto; padding: 2rem 1rem; }
.notice { background: #fff; padding: 1rem; border: 1px solid #006b63; }
button { background: #006b63; color: #fff; border: 0; padding: .75rem 1rem; font: inherit; cursor: pointer; }
button:focus-visible { outline: 3px solid #243330; outline-offset: 3px; }
</style>