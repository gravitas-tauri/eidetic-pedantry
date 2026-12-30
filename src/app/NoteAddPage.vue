<script setup lang="ts">
import { computed, inject, onMounted, ref } from 'vue'
import { onBeforeRouteLeave, useRoute, useRouter } from 'vue-router'
import { servicesKey } from './providers'
import { addNote, captureDecks } from '../modules/capture'
import type { CaptureInput } from '../modules/capture'
import CaptureForm from '../modules/capture/CaptureForm.vue'
import { DeckConflict, StaleDeckError } from '../core/storage'
import { DEFAULT_DECK_ID, languageName, type Deck, type LanguagePair } from '../core/model'
import { reportError } from '../shared/reportError'

const services = inject(servicesKey)
const router = useRouter()
const decks = ref<readonly Deck[]>([])
const fromDeck = useRoute().query.fromDeck
const origin = typeof fromDeck === 'string' && fromDeck ? fromDeck : undefined
const missingOrigin = ref(false)
const deckId = ref<string>(origin ?? DEFAULT_DECK_ID)
const destination = computed(() => origin && decks.value.some(deck => deck.id === origin)
  ? { name: 'deck', params: { deckId: origin } }
  : { name: 'library' })
const selected = computed(() => decks.value.find(deck => deck.id === deckId.value))
const defaultPair = ref<LanguagePair | null>(null)
const pair = computed(() => selected.value ?? defaultPair.value)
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
    decks.value = await captureDecks(services.value)
    if (origin && !selected.value) missingOrigin.value = true
    else if (!selected.value && decks.value.length) deckId.value = decks.value[0]!.id
  } catch (cause) {
    reportError('Load default deck', cause)
    loadError.value = true
  } finally {
    loading.value = false
  }
}

async function save(input: CaptureInput) {
  if (!services?.value || busy.value) return
  if (deckId.value !== DEFAULT_DECK_ID && !selected.value) {
    error.value = 'That deck is unavailable. Choose another deck before saving.'
    return
  }
  busy.value = true
  saved.value = false
  error.value = null
  try {
    await addNote(input, services.value, selected.value)
    if (!selected.value) {
      defaultPair.value = { targetLanguageCode: input.targetLanguageCode, baseLanguageCode: input.baseLanguageCode }
      try {
        decks.value = await captureDecks(services.value)
      } catch (cause) {
        reportError('Refresh decks after saving note', cause)
      }
    }
    saved.value = true
    if (destination.value.name === 'deck') void router.push(destination.value)
  } catch (cause) {
    if (cause instanceof StaleDeckError) {
      try {
        decks.value = await captureDecks(services.value)
        if (deckId.value !== DEFAULT_DECK_ID && !decks.value.some(deck => deck.id === deckId.value)) {
          deckId.value = decks.value[0]?.id ?? DEFAULT_DECK_ID
        }
      } catch (refreshError) {
        reportError('Refresh decks', refreshError)
      }
      error.value = 'That deck is unavailable or its defaults changed. Nothing was saved. Check the deck and languages before saving.'
    } else if (cause instanceof DeckConflict) {
      decks.value = [...decks.value.filter(deck => deck.id !== cause.deck.id), cause.deck]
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
    Loading decks…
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
  <p v-else-if="missingOrigin">
    This deck is unavailable. <RouterLink :to="{ name: 'library' }">Return to Library</RouterLink>
  </p>
  <template v-else>
    <label
      v-if="decks.length > 1"
      class="deck"
    >Deck
      <select
        v-model="deckId"
        :disabled="busy"
        @change="saved = false; error = null"
      >
        <option
          v-for="deck in decks"
          :key="deck.id"
          :value="deck.id"
        >
          {{ deck.name }}
        </option>
      </select>
    </label>
    <p
      v-else-if="selected"
      class="muted"
    >
      Deck · {{ selected.name }}
    </p>
    <CaptureForm
      ref="captureForm"
      :pair="pair"
      :lexicon="services?.lexicon"
      :busy="busy"
      :error="error"
      :saved="saved"
      @submit="save"
      @cancel="router.push(destination)"
    />
  </template>
</template>

<style scoped>
.deck { display: flex; align-items: center; gap: var(--space-3); }
.deck select { flex: 1; min-width: 0; font-size: 1rem; }
</style>