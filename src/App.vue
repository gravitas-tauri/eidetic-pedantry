<script setup lang="ts">
/* global __BUILD_TIMESTAMP__ */
import { nextTick, onBeforeUnmount, onMounted, provide, ref, shallowRef, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { pwaState, reloadForUpdate } from './app/pwa'
import { createServices, servicesKey } from './app/providers'
import type { Services } from './app/providers'
import { purgeIndexedDbStorage } from './infra/storage/indexeddb'
import { reportError } from './shared/reportError'

const buildTimestamp = __BUILD_TIMESTAMP__
const services = shallowRef<Services | null>(null)
const storageError = shallowRef(false)
const opening = ref(true)
const removedButCannotOpen = ref(false)
const invalidated = ref(false)
const route = useRoute()
const router = useRouter()
const purgeState = ref<'confirm' | 'pending' | 'blocked' | 'failed' | 'complete'>('confirm')
const backupUnavailable = ref(false)
const message = ref<HTMLElement | null>(null)
const heading = ref<HTMLElement | null>(null)
provide(servicesKey, services)

function invalidate() {
  services.value = null
  invalidated.value = true
}

async function openStorage() {
  try {
    services.value = await createServices(invalidate)
    storageError.value = false
  } catch (cause) {
    reportError('Open local storage', cause)
    storageError.value = true
  }
}

onMounted(async () => { await openStorage(); opening.value = false })
const removeGuard = router.beforeEach(() => purgeState.value !== 'pending' && purgeState.value !== 'blocked')
onBeforeUnmount(() => { removeGuard(); services.value?.closeStorage?.() })
watch(() => route.name, async (name) => {
  purgeState.value = 'confirm'
  backupUnavailable.value = false
  if (name === 'purge') {
    await nextTick()
    heading.value?.focus()
  }
})

async function focusMessage() {
  await nextTick()
  message.value?.focus()
}

async function purge() {
  if (purgeState.value !== 'confirm') return
  purgeState.value = 'pending'
  void focusMessage()
  services.value?.closeStorage?.()
  services.value = null
  try {
    await purgeIndexedDbStorage(() => { purgeState.value = 'blocked' })
  } catch (cause) {
    reportError('Purge local data', cause)
    purgeState.value = 'failed'
    await openStorage()
    await focusMessage()
    return
  }
  await openStorage()
  if (storageError.value) {
    removedButCannotOpen.value = true
    purgeState.value = 'confirm'
    await focusMessage()
    return
  }
  purgeState.value = 'complete'
  await focusMessage()
}

async function retry() {
  purgeState.value = 'confirm'
  await nextTick()
  heading.value?.focus()
}
</script>

<template>
  <main>
    <h1>Eidetic Pedantry</h1>
    <p
      v-if="invalidated"
      role="alert"
    >
      Local data changed in another window. Reload this window before continuing.
    </p>
    <section v-else-if="route.name === 'purge' && !opening && !removedButCannotOpen">
      <h2
        ref="heading"
        tabindex="-1"
      >
        Purge local data
      </h2>
      <template v-if="purgeState === 'confirm'">
        <p>This permanently removes all notes, cards, review history and settings on this device. This cannot be undone in the app. Saved backup and note files are not removed.</p>
        <RouterLink
          v-if="services"
          :to="{ name: 'backup' }"
        >Back up data</RouterLink>
        <button
          v-else
          type="button"
          @click="backupUnavailable = true"
        >
          Back up data
        </button>
        <p
          v-if="backupUnavailable"
          role="status"
        >
          Local storage must open before a backup can be made.
        </p>
        <RouterLink :to="{ name: 'home' }">Cancel</RouterLink>
        <button
          type="button"
          @click="purge"
        >
          Purge local data
        </button>
      </template>
      <p
        v-else-if="purgeState === 'pending' || purgeState === 'blocked'"
        ref="message"
        tabindex="-1"
        role="status"
      >
        {{ purgeState === 'blocked' ? 'Close other windows of this app to finish removing local data. Removal is still pending.' : 'Removing local data…' }}
      </p>
      <template v-else-if="purgeState === 'failed'">
        <p
          ref="message"
          tabindex="-1"
          role="alert"
        >
          Could not remove local data. Nothing was removed. Please try again.
        </p>
        <button
          type="button"
          @click="retry"
        >
          Try again
        </button>
        <RouterLink :to="{ name: 'home' }">Cancel</RouterLink>
      </template>
      <template v-else>
        <p
          ref="message"
          tabindex="-1"
          role="status"
        >
          Local data removed from this device.
        </p>
        <RouterLink :to="{ name: 'home' }">Home</RouterLink>
        <RouterLink :to="{ name: 'note-import' }">Import notes</RouterLink>
        <RouterLink :to="{ name: 'restore' }">Restore backup</RouterLink>
      </template>
    </section>
    <div
      v-else-if="storageError"
      role="alert"
    >
      <p
        ref="message"
        tabindex="-1"
      >{{ removedButCannotOpen ? 'Local data was removed, but storage could not be opened. Check your browser settings and reload.' : 'Local storage could not be opened. Check your browser settings and reload to try again.' }}</p>
      <RouterLink
        v-if="!removedButCannotOpen"
        :to="{ name: 'purge' }"
      >Purge local data</RouterLink>
    </div>
    <p
      v-else-if="!services"
      role="status"
    >
      Opening local storage…
    </p>
    <RouterView v-else />
    <p>Build: <time :datetime="buildTimestamp">{{ buildTimestamp }}</time></p>
    <div
      v-if="pwaState.updateAvailable && purgeState !== 'pending' && purgeState !== 'blocked'"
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