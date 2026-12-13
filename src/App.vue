<script setup lang="ts">
/* global __BUILD_TIMESTAMP__ */
import { pwaState, reloadForUpdate } from './app/pwa'

const buildTimestamp = __BUILD_TIMESTAMP__
</script>

<template>
  <main>
    <h1>Eidetic Pedantry</h1>
    <p>A calm place to remember the language you encounter.</p>
    <p>Build: <time :datetime="buildTimestamp">{{ buildTimestamp }}</time></p>
    <div
      v-if="pwaState.updateAvailable"
      class="notice"
      role="status"
    >
      <p>A new version is available.</p>
      <button
        type="button"
        @click="reloadForUpdate"
      >
        Reload to update
      </button>
    </div>
    <p
      v-if="pwaState.error"
      role="alert"
    >
      {{ pwaState.error }}
    </p>
  </main>
</template>

<style>
body { margin: 0; background: #faf8f3; color: #243330; font-family: system-ui, sans-serif; }
main { max-width: 42rem; margin: 0 auto; padding: 2rem 1rem; }
.notice { background: #fff; padding: 1rem; border: 1px solid #006b63; }
button { background: #006b63; color: #fff; border: 0; padding: .75rem 1rem; font: inherit; cursor: pointer; }
button:focus-visible { outline: 3px solid #243330; outline-offset: 3px; }
</style>