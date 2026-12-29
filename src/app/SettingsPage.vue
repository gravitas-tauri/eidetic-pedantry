<script setup lang="ts">
import { computed, inject, nextTick, onBeforeUnmount, onMounted, ref, shallowRef, toRaw, watch } from 'vue'
import { onBeforeRouteLeave, useRoute, useRouter } from 'vue-router'
import type { JsonValue } from '../core/model'
import { defaultPreferences, defaultSession, readSessionDefaults, validPreferences } from '../core/preferences'
import { reportError } from '../shared/reportError'
import { servicesKey } from './providers'
import type { Settings } from '../core/storage'
import AppDialog from '../shared/ui/AppDialog.vue'
import SettingsTools from './SettingsTools.vue'
import BackupPage from '../modules/backup/BackupPage.vue'
import { deliverFile } from '../infra/platform/fileSink'
import RestorePage from '../modules/restore/RestorePage.vue'
import { readJsonBackup, writeJsonBackup } from '../infra/importExport/json'

const route = useRoute()
const router = useRouter()
const services = inject(servicesKey)!.value!
const storage = services.storage
const restoring = ref(false)

function closeDialog() {
  if (!restoring.value) void router.replace({ name: 'data' })
}

const original = shallowRef<JsonValue>()
let originalSession: JsonValue | undefined
const size = ref('')
const minimum = ref('')
const draft = ref(defaultPreferences())
const loading = ref(true)
const failed = ref(false)
const invalid = ref(false)
const saving = ref(false)
const conflict = ref(false)
const error = ref('')
const saved = ref(false)
let active = true
const savedTheme = ref<string>()
const savedSession = shallowRef(defaultSession)
const dirty = computed(() => invalid.value || draft.value.theme !== savedTheme.value
  || !/^\d+$/.test(size.value) || Number(size.value) !== savedSession.value.size
  || !/^\d+$/.test(minimum.value) || Number(minimum.value) !== savedSession.value.minimumNew)
watch(() => draft.value.theme, theme => { document.documentElement.dataset.theme = theme })
onBeforeUnmount(() => {
  active = false
  if (savedTheme.value) document.documentElement.dataset.theme = savedTheme.value
})
const retryButton = ref<HTMLButtonElement>()
const form = ref<HTMLFormElement>()

let loadRequest = 0

function applySettings(settings?: Settings) {
  // A restore can finish while the initial Settings read is still pending.
  loadRequest++
  loading.value = saved.value = conflict.value = false
  error.value = ''
  failed.value = !settings
  if (!settings) {
    if (savedTheme.value) document.documentElement.dataset.theme = savedTheme.value
    return
  }
  const { preferences, studySession } = settings
  original.value = preferences
  originalSession = studySession
  const session = readSessionDefaults(studySession)
  savedSession.value = session ?? defaultSession
  size.value = String(session?.size ?? defaultSession.size)
  minimum.value = String(session?.minimumNew ?? defaultSession.minimumNew)
  invalid.value = !session || (preferences !== undefined && !validPreferences(preferences))
  draft.value = validPreferences(preferences) ? structuredClone(preferences) : defaultPreferences()
  savedTheme.value = draft.value.theme
  document.documentElement.dataset.theme = savedTheme.value
}

async function load() {
  const request = ++loadRequest
  loading.value = true
  failed.value = conflict.value = false
  error.value = ''
  try {
    const settings = await storage.readSettings()
    if (active && request === loadRequest) applySettings(settings)
  } catch (cause) {
    if (!active || request !== loadRequest) return
    reportError('Load settings', cause)
    failed.value = true
  } finally {
    loading.value = false
  }
}

async function retry() {
  await load()
  await nextTick()
  if (failed.value) retryButton.value?.focus()
  else form.value?.querySelector('select')?.focus()
}

async function save() {
  if (!dirty.value || saving.value || conflict.value) return
  saved.value = false
  error.value = ''
  const limits = { size: Number(size.value), minimumNew: Number(minimum.value) }
  if (!/^\d+$/.test(size.value) || !Number.isSafeInteger(limits.size) || limits.size < 1) {
    error.value = 'Session size must be a positive whole number.'
    form.value?.querySelector<HTMLInputElement>('#session-size')?.focus()
    return
  }
  if (!/^\d+$/.test(minimum.value) || !readSessionDefaults(limits)) {
    error.value = 'Minimum new cards must be a whole number between zero and the session size.'
    form.value?.querySelector<HTMLInputElement>('#minimum-new')?.focus()
    return
  }
  const value = structuredClone(toRaw(draft.value))
  saving.value = true
  try {
    const previous = readSessionDefaults(originalSession)
    const changed = previous?.size !== limits.size || previous.minimumNew !== limits.minimumNew
    if (!await storage.updateSetting({
      key: 'preferences', value, expected: original.value,
      ...(changed ? { session: { value: limits, expected: originalSession } } : {}),
    })) {
      conflict.value = true
      return
    }
    if (!active) return
    if (changed) originalSession = limits
    original.value = value
    savedSession.value = limits
    savedTheme.value = value.theme
    invalid.value = false
    saved.value = true
  } catch (cause) {
    reportError('Save settings', cause)
    error.value = 'Could not save settings. Try again.'
  } finally {
    saving.value = false
  }
}

function beforeUnload(event: BeforeUnloadEvent) {
  event.preventDefault()
  event.returnValue = ''
}

watch(saving, (pending, _, onCleanup) => {
  if (!pending) return
  window.addEventListener('beforeunload', beforeUnload)
  onCleanup(() => window.removeEventListener('beforeunload', beforeUnload))
}, { flush: 'sync' })

onMounted(load)
onBeforeRouteLeave(() => !saving.value)
</script>

<template>
  <p
    v-if="loading"
    role="status"
  >
    Loading settings…
  </p>
  <div
    v-else-if="failed"
    role="alert"
  >
    <p>Could not load settings.</p>
    <button
      ref="retryButton"
      type="button"
      @click="retry"
    >
      Try again
    </button>
  </div>
  <form
    v-else
    ref="form"
    @submit.prevent="save"
    @change="saved = false; error = ''"
  >
    <p
      v-if="invalid"
      role="alert"
    >
      Stored settings are invalid. Saving will replace them.
    </p>
    <div class="panel">
      <label>Theme
        <select
          v-model="draft.theme"
          :disabled="saving"
        >
          <option value="light">Light</option>
          <option value="dark">Dark</option>
        </select>
      </label>
      <label>Session size
        <input
          id="session-size"
          v-model="size"
          inputmode="numeric"
          :disabled="saving"
          @input="saved = false; error = ''"
        >
      </label>
      <label>Minimum new
        <input
          id="minimum-new"
          v-model="minimum"
          inputmode="numeric"
          :disabled="saving"
          @input="saved = false; error = ''"
        >
      </label>
    </div>
    <button
      class="button-primary"
      :aria-disabled="!dirty || saving || conflict"
      type="submit"
    >
      Save settings
    </button>
    <p role="status">
      {{ saving ? 'Saving…' : saved ? 'Settings saved.' : '' }}
    </p>
    <p
      v-if="error"
      role="alert"
    >
      {{ error }}
    </p>
    <div
      v-if="conflict"
      role="alert"
    >
      <p>Settings changed in another window.</p>
      <button
        type="button"
        @click="retry"
      >
        Reload settings
      </button>
    </div>
  </form>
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

<style scoped>
label { display: flex; align-items: center; gap: var(--space-3); min-height: var(--control-height); }
div.panel > label input, select { width: 7rem; }
div.panel > label { flex-wrap: wrap; justify-content: space-between; margin-block: var(--space-3); }
</style>
