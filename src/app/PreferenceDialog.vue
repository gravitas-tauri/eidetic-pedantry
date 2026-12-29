<script setup lang="ts">
import { computed, inject, nextTick, onBeforeUnmount, ref, watch } from 'vue'
import { onBeforeRouteLeave } from 'vue-router'
import { defaultPreferences, defaultSession, readSessionDefaults, validPreferences } from '../core/preferences'
import type { Settings, SettingUpdate } from '../core/storage'
import { reportError } from '../shared/reportError'
import AppDialog from '../shared/ui/AppDialog.vue'
import { servicesKey } from './providers'
import { useCloseSettingsDialog } from './useCloseSettingsDialog'

const props = defineProps<{ kind: 'theme' | 'session-defaults', settings: Settings }>()
const emit = defineEmits<{ saved: [Settings | undefined], reload: [] }>()
const storage = inject(servicesKey)!.value!.storage
const close = useCloseSettingsDialog()
const editingTheme = props.kind === 'theme'
const { preferences, studySession } = props.settings
const original = validPreferences(preferences) ? preferences : defaultPreferences()
const session = readSessionDefaults(studySession)
const invalid = editingTheme ? preferences !== undefined && !validPreferences(preferences) : !session
const limits = session ?? defaultSession
const theme = ref(original.theme)
const size = ref(String(limits.size))
const minimum = ref(String(limits.minimumNew))
const saving = ref(false)
const conflict = ref(false)
const error = ref('')
const sizeField = ref<HTMLInputElement>()
const minimumField = ref<HTMLInputElement>()
const reloadButton = ref<HTMLButtonElement>()
const dirty = computed(() => invalid || (editingTheme
  ? theme.value !== original.theme
  : !/^\d+$/.test(size.value) || Number(size.value) !== limits.size
    || !/^\d+$/.test(minimum.value) || Number(minimum.value) !== limits.minimumNew))

let committed = false
if (editingTheme) {
  watch(theme, value => { document.documentElement.dataset.theme = value })
  onBeforeUnmount(() => {
    if (!committed) document.documentElement.dataset.theme = original.theme
  })
}

function update(): SettingUpdate | undefined {
  if (editingTheme) {
    return { key: 'preferences', value: { ...original, theme: theme.value }, expected: preferences }
  }
  const value = { size: Number(size.value), minimumNew: Number(minimum.value) }
  if (!/^\d+$/.test(size.value) || !Number.isSafeInteger(value.size) || value.size < 1) {
    error.value = 'Session size must be a positive whole number.'
    sizeField.value?.focus()
    return
  }
  if (!/^\d+$/.test(minimum.value) || !readSessionDefaults(value)) {
    error.value = 'Minimum new cards must be a whole number between zero and the session size.'
    minimumField.value?.focus()
    return
  }
  return { key: 'studySession', value, expected: studySession }
}

// The write has committed. A failed read must never invite a second write.
async function refreshSettings() {
  try {
    return await storage.readSettings()
  } catch (cause) {
    reportError('Refresh saved settings', cause)
    return undefined
  }
}

async function save() {
  if (!dirty.value || saving.value || conflict.value || committed) return
  error.value = ''
  const change = update()
  if (!change) return
  saving.value = true
  try {
    if (!await storage.updateSetting(change)) {
      conflict.value = true
      await nextTick()
      reloadButton.value?.focus()
      return
    }
    committed = true
    emit('saved', await refreshSettings())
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
onBeforeRouteLeave(() => !saving.value)
</script>

<template>
  <AppDialog
    open
    :title="editingTheme ? 'Theme' : 'Session defaults'"
    :busy="saving"
    @cancel="close"
  >
    <form
      @submit.prevent="save"
      @input="error = ''"
    >
      <p
        v-if="invalid"
        role="alert"
      >
        The stored {{ editingTheme ? 'preferences are' : 'session limits are' }} invalid. Saving will replace them.
      </p>
      <label v-if="editingTheme">Theme
        <select
          v-model="theme"
          :disabled="saving"
        >
          <option value="light">Light</option>
          <option value="dark">Dark</option>
        </select>
      </label>
      <template v-else>
        <label>Session size
          <input
            id="session-size"
            ref="sizeField"
            v-model="size"
            inputmode="numeric"
            :disabled="saving"
          >
        </label>
        <label>Minimum new
          <input
            id="minimum-new"
            ref="minimumField"
            v-model="minimum"
            inputmode="numeric"
            :disabled="saving"
          >
        </label>
      </template>
      <p
        v-if="saving"
        role="status"
      >
        Saving…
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
          ref="reloadButton"
          type="button"
          @click="emit('reload')"
        >
          Reload settings
        </button>
      </div>
      <div class="form-actions">
        <button
          type="button"
          :disabled="saving"
          @click="close"
        >
          Cancel
        </button>
        <button
          class="button-primary"
          :aria-disabled="!dirty || saving || conflict"
          type="submit"
        >
          Save
        </button>
      </div>
    </form>
  </AppDialog>
</template>

<style scoped>
label { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: var(--space-3); }
input, select { width: 7rem; }
</style>
