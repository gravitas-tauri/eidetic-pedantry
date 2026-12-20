<script setup lang="ts">
import { inject, onMounted, ref } from 'vue'
import { onBeforeRouteLeave } from 'vue-router'
import { servicesKey } from './providers'
import { addNote, defaultDeck } from '../modules/capture'
import type { CaptureInput } from '../modules/capture'
import CaptureForm from '../modules/capture/CaptureForm.vue'
import { DeckConflict } from '../core/storage'
import { languageName, type LanguagePair } from '../core/model'
import { reportError } from '../shared/reportError'

const services = inject(servicesKey)
const pair = ref<LanguagePair | null>(null)
const loading = ref(true)
const loadError = ref(false)
const busy = ref(false)
const error = ref<string | null>(null)
const saved = ref(false)
const captureForm = ref<InstanceType<typeof CaptureForm> | null>(null)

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
    pair.value = await defaultDeck(services.value)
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
    pair.value = { targetLanguageCode: input.targetLanguageCode, baseLanguageCode: input.baseLanguageCode }
    saved.value = true
  } catch (cause) {
    if (cause instanceof DeckConflict) {
      pair.value = cause.deck
      error.value = `This deck uses ${languageName(cause.deck.targetLanguageCode)} and ${languageName(cause.deck.baseLanguageCode)}. Check your entries before saving.`
    } else {
      reportError('Save note', cause)
      error.value = 'Could not save note. Try again.'
    }
  } finally {
    busy.value = false
  }
}

onMounted(load)
</script>

<template>
  <p class="muted">
    Target text and meaning are required.
  </p>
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
    <p>Could not load deck.</p>
    <button
      type="button"
      @click="load"
    >
      Retry
    </button>
  </div>
  <CaptureForm
    v-else
    ref="captureForm"
    :pair="pair"
    :busy="busy"
    :error="error"
    :saved="saved"
    @submit="save"
  />
</template>