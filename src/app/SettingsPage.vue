<script setup lang="ts">
import { inject, nextTick, onBeforeUnmount, onMounted, ref, shallowRef, toRaw, watch } from 'vue'
import { onBeforeRouteLeave } from 'vue-router'
import { languages, type JsonValue } from '../core/model'
import { defaultPreferences, playableTypes, validPreferences } from '../core/preferences'
import { reportError } from '../shared/reportError'
import { servicesKey } from './providers'

const storage = inject(servicesKey)!.value!.storage
const original = shallowRef<JsonValue>()
const draft = ref(defaultPreferences())
const loading = ref(true)
const failed = ref(false)
const invalid = ref(false)
const saving = ref(false)
const conflict = ref(false)
const error = ref('')
const saved = ref(false)
let active = true
let savedTheme: string | undefined
watch(() => draft.value.theme, theme => { document.documentElement.dataset.theme = theme })
onBeforeUnmount(() => {
  active = false
  if (savedTheme) document.documentElement.dataset.theme = savedTheme
})
const retryButton = ref<HTMLButtonElement>()
const form = ref<HTMLFormElement>()

async function load() {
  loading.value = true
  failed.value = conflict.value = false
  error.value = ''
  try {
    const { preferences } = await storage.readSettings()
    if (!active) return
    original.value = preferences
    invalid.value = preferences !== undefined && !validPreferences(preferences)
    draft.value = validPreferences(preferences) ? structuredClone(preferences) : defaultPreferences()
    savedTheme = draft.value.theme
    document.documentElement.dataset.theme = savedTheme
  } catch (cause) {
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
  else form.value?.querySelector('input')?.focus()
}

async function save() {
  if (saving.value || conflict.value) return
  saved.value = false
  error.value = ''
  const value = structuredClone(toRaw(draft.value))
  if (!validPreferences(value)) {
    error.value = 'Choose at least one language and one card type.'
    form.value?.querySelector<HTMLInputElement>(draft.value.activeLanguages.length ? '[name="type"]' : '[name="language"]')?.focus()
    return
  }
  saving.value = true
  try {
    if (!await storage.updateSetting({ key: 'preferences', value, expected: original.value })) {
      conflict.value = true
      return
    }
    if (!active) return
    original.value = value
    savedTheme = value.theme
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
    <p class="muted">
      Choose which cards count towards Study and appear in new sessions. All cards stay in your library.
    </p>
    <div class="panel">
      <fieldset :disabled="saving">
        <legend>Active languages</legend>
        <label
          v-for="language in languages"
          :key="language.code"
        >
          <input
            v-model="draft.activeLanguages"
            type="checkbox"
            name="language"
            :value="language.code"
          >
          {{ language.name }}
        </label>
      </fieldset>
    </div>
    <div class="panel">
      <fieldset :disabled="saving">
        <legend>Enabled card types</legend>
        <label
          v-for="type in playableTypes"
          :key="type"
        >
          <input
            v-model="draft.enabledCardTypes"
            type="checkbox"
            name="type"
            :value="type"
          >
          {{ type === 'recognition' ? 'Recognition' : 'Production' }}
        </label>
      </fieldset>
    </div>
    <div class="panel">
      <label>Typed-answer strictness
        <select
          v-model="draft.strictness"
          :disabled="saving"
          aria-describedby="strictness-help"
        >
          <option value="forgiving">Forgiving</option>
          <option value="strict">Strict</option>
        </select>
      </label>
      <p
        id="strictness-help"
        class="muted"
      >
        Saved for future typed answers. This does not affect self-grading.
      </p>
      <label>Theme
        <select
          v-model="draft.theme"
          aria-describedby="theme-help"
          :disabled="saving"
        >
          <option value="light">Light</option>
          <option value="dark">Dark</option>
        </select>
      </label>
      <p
        id="theme-help"
        class="muted"
      >
        Preview the theme here. Save settings to keep it.
      </p>
    </div>
    <button
      class="button-primary"
      :aria-disabled="saving || conflict"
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
</template>

<style scoped>
label { display: flex; align-items: center; gap: var(--space-3); min-height: var(--control-height); }
fieldset label { margin: 0; }
input { min-height: 0; width: 1.25rem; height: 1.25rem; accent-color: var(--color-brand); }
div.panel > label { flex-wrap: wrap; justify-content: space-between; margin-block: var(--space-3); }
</style>
