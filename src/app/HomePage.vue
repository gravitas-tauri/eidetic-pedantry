<script setup lang="ts">
import { inject, onMounted, ref } from 'vue'
import { onBeforeRouteLeave } from 'vue-router'
import { servicesKey } from './providers'
import { addNote, defaultLanguage } from '../modules/capture'
import type { CaptureInput } from '../modules/capture'
import CaptureForm from '../modules/capture/CaptureForm.vue'
import DueSummary from './DueSummary.vue'
import StartSession from './StartSession.vue'
import { reportError } from '../shared/reportError'

const services = inject(servicesKey)
const language = ref<string | null>(null)
const loading = ref(true)
const loadError = ref(false)
const busy = ref(false)
const error = ref<string | null>(null)
const saved = ref(false)
const dueSummary = ref<InstanceType<typeof DueSummary> | null>(null)
const captureForm = ref<InstanceType<typeof CaptureForm> | null>(null)
const captureHeading = ref<HTMLElement | null>(null)

onBeforeRouteLeave(() => {
  if (busy.value) return false
  return !captureForm.value?.dirty || window.confirm('Discard your unsaved note?')
})

async function load() {
  loading.value = true
  loadError.value = false
  try {
    if (!services?.value) {
      // noinspection ExceptionCaughtLocallyJS
      throw new Error('Services unavailable')
    }
    language.value = await defaultLanguage(services.value)
  } catch (cause) {
    reportError('Load default deck', cause)
    loadError.value = true
  } finally {
    loading.value = false
  }
}

async function save(input: CaptureInput) {
  if (!services?.value || busy.value) return
  busy.value = true
  saved.value = false
  error.value = null
  try {
    await addNote(input, services.value)
    language.value = input.languageCode
    saved.value = true
    void dueSummary.value?.refresh()
  } catch (cause) {
    reportError('Save note', cause)
    error.value = 'Could not save your note. Your entries are still here; please try again.'
    try {
      const currentLanguage = await defaultLanguage(services.value)
      if (currentLanguage && currentLanguage !== input.languageCode) {
        language.value = currentLanguage
        error.value = 'The default deck language was chosen in another window. Check your entries before saving again.'
      }
    } catch (cause) {
      reportError('Reload default deck after save failure', cause)
      // Keep the original error and the user's entries when storage is unavailable.
    }
  } finally {
    busy.value = false
  }
}

onMounted(load)
</script>

<template>
  <DueSummary ref="dueSummary" />
  <StartSession
    @reviewed="dueSummary?.refresh()"
    @add-note="captureHeading?.focus()"
  />
  <p><RouterLink :to="{ name: 'notes' }">Notes</RouterLink></p>
  <p><RouterLink :to="{ name: 'note-import' }">Import notes</RouterLink></p>
  <p><RouterLink :to="{ name: 'backup' }">Back up data</RouterLink></p>
  <p><RouterLink :to="{ name: 'restore' }">Restore backup</RouterLink></p>
  <p><RouterLink :to="{ name: 'purge' }">Purge local data</RouterLink></p>
  <h2
    id="add-note"
    ref="captureHeading"
    tabindex="-1"
  >
    Add a note
  </h2>
  <p
    v-if="loading"
    role="status"
  >
    Loading your default deck…
  </p>
  <div
    v-else-if="loadError"
    role="alert"
  >
    <p>Could not load your default deck.</p>
    <button
      type="button"
      @click="load"
    >
      Try again
    </button>
  </div>
  <CaptureForm
    v-else
    ref="captureForm"
    :language-code="language"
    :busy="busy"
    :error="error"
    :saved="saved"
    @submit="save"
  />
</template>