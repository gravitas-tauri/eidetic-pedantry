<script setup lang="ts">
import { computed, inject, nextTick, onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue'
import { useRoute } from 'vue-router'
import { defaultSession, readSessionDefaults, validPreferences } from '../core/preferences'
import type { Settings } from '../core/storage'
import { reportError } from '../shared/reportError'
import AppDialog from '../shared/ui/AppDialog.vue'
import ListRow from '../shared/ui/ListRow.vue'
import BackupPage from '../modules/backup/BackupPage.vue'
import { deliverFile } from '../infra/platform/fileSink'
import RestorePage from '../modules/restore/RestorePage.vue'
import { readJsonBackup, writeJsonBackup } from '../infra/importExport/json'
import { servicesKey } from './providers'
import PreferenceDialog from './PreferenceDialog.vue'
import SettingsTools from './SettingsTools.vue'
import { useCloseSettingsDialog } from './useCloseSettingsDialog'

const route = useRoute()
const services = inject(servicesKey)!.value!
const restoring = ref(false)
const close = useCloseSettingsDialog()
const settings = shallowRef<Settings>()
const loading = ref(true)
const saved = ref(false)
const retryButton = ref<HTMLButtonElement>()
const rows = ref<HTMLElement>()
const theme = computed(() => {
  const preferences = settings.value?.preferences
  return validPreferences(preferences) ? preferences.theme : 'light'
})
const session = computed(() => readSessionDefaults(settings.value?.studySession) ?? defaultSession)
let loadRequest = 0

function closeDialog() {
  if (!restoring.value) close()
}

function applySettings(snapshot?: Settings) {
  // A restore can finish while the initial Settings read is still pending.
  loadRequest++
  settings.value = snapshot
  loading.value = false
  if (snapshot) document.documentElement.dataset.theme = theme.value
}

async function load() {
  const request = ++loadRequest
  loading.value = true
  try {
    const snapshot = await services.storage.readSettings()
    if (request === loadRequest) applySettings(snapshot)
  } catch (cause) {
    if (request !== loadRequest) return
    reportError('Load settings', cause)
    applySettings()
  }
}

async function retry() {
  await load()
  await nextTick()
  if (!settings.value) retryButton.value?.focus()
  else if (!route.meta.dialog) rows.value?.querySelector('button')?.focus()
}

function savedPreference(snapshot: Settings | undefined) {
  applySettings(snapshot)
  saved.value = true
  close()
}

watch(() => route.meta.dialog, dialog => {
  if (dialog) saved.value = false
})
// A failed read leaves no preference editor to display, including on browser Forward.
watch([() => route.meta.dialog, loading], ([dialog, pending]) => {
  if (!pending && !settings.value && (dialog === 'theme' || dialog === 'session-defaults')) close()
})
// Only some configurations have sync, but its address exists in all of them.
watch(() => route.meta.dialog, dialog => {
  if (dialog === 'sync' && !services.syncControls) close()
}, { immediate: true })
onMounted(load)
onBeforeUnmount(() => { loadRequest++ })
</script>

<template>
  <h2>Preferences</h2>
  <p
    v-if="loading"
    role="status"
  >
    Loading settings…
  </p>
  <div
    v-else-if="!settings"
    role="alert"
  >
    <p>{{ saved ? 'Could not refresh settings.' : 'Could not load settings.' }}</p>
    <button
      ref="retryButton"
      data-dialog="theme session-defaults"
      type="button"
      @click="retry"
    >
      Try again
    </button>
  </div>
  <div
    v-else
    ref="rows"
    class="rows"
  >
    <ListRow
      title="Theme"
      :detail="theme === 'dark' ? 'Dark' : 'Light'"
      data-dialog="theme"
      cue="dialog"
      @click="$router.push({ name: 'theme' })"
    />
    <ListRow
      title="Session defaults"
      :detail="`${session.size} ${session.size === 1 ? 'card' : 'cards'} · Minimum new ${session.minimumNew}`"
      data-dialog="session-defaults"
      cue="dialog"
      @click="$router.push({ name: 'session-defaults' })"
    />
  </div>
  <p role="status">
    {{ saved && !route.meta.dialog ? 'Settings saved.' : '' }}
  </p>
  <PreferenceDialog
    v-if="!loading && settings && (route.meta.dialog === 'theme' || route.meta.dialog === 'session-defaults')"
    :key="route.meta.dialog"
    :kind="route.meta.dialog"
    :settings="settings"
    @saved="savedPreference"
    @reload="retry"
  />
  <component
    :is="services.syncControls"
    v-if="services.sync && services.syncControls"
    :sync="services.sync"
    @settled="load"
  />
  <SettingsTools />
  <AppDialog
    v-if="route.meta.dialog === 'backup' || route.meta.dialog === 'restore'"
    open
    :title="route.meta.dialog === 'backup' ? 'Back up data' : 'Restore backup'"
    :busy="restoring"
    @cancel="closeDialog"
  >
    <BackupPage
      v-if="route.meta.dialog === 'backup'"
      :services="services"
      :codec="{ read: readJsonBackup, write: writeJsonBackup }"
      :deliver="deliverFile"
    />
    <RestorePage
      v-else
      :services="services"
      :read="readJsonBackup"
      @writing="restoring = $event"
      @restored="applySettings"
    />
    <button
      type="button"
      :disabled="restoring"
      @click="closeDialog"
    >
      Close
    </button>
  </AppDialog>
</template>
