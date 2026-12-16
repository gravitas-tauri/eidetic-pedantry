<script setup lang="ts">
import { computed, inject, ref, shallowRef } from 'vue'
import type { Card, Grade, Note } from '../core/model'
import { gradeCard, startSession } from '../modules/study'
import { servicesKey } from './providers'
import { reportError } from './reportError'

const services = inject(servicesKey)
const queue = shallowRef<readonly Card[] | null>(null)
const notes = shallowRef<readonly Note[]>([])
const index = ref(0)
const revealed = ref(false)
const saving = ref(false)
const saveError = ref(false)
const loading = ref(false)
const error = ref(false)
const emit = defineEmits<{ reviewed: [] }>()
const current = computed(() => queue.value?.[index.value])
const note = computed(() => notes.value.find(item => item.id === current.value?.noteId))

async function start() {
  if (loading.value || saving.value) return
  loading.value = true
  error.value = false
  queue.value = null
  try {
    if (!services?.value) {
      // noinspection ExceptionCaughtLocallyJS
      throw new Error('Services unavailable')
    }
    const cards = await startSession(services.value)
    const savedNotes = await services.value.storage.readNotes()
    if (cards.some(card => card.type !== 'recognition' || !savedNotes.some(note => note.id === card.noteId))) {
      // noinspection ExceptionCaughtLocallyJS
      throw new Error('Session contains an unsupported or missing card')
    }
    notes.value = savedNotes
    index.value = 0
    revealed.value = false
    saveError.value = false
    queue.value = cards
  } catch (cause) {
    reportError('Start session', cause)
    error.value = true
  } finally {
    loading.value = false
  }
}

async function grade(value: Grade) {
  if (!services?.value || !current.value || !revealed.value || saving.value) return
  saving.value = true
  saveError.value = false
  try {
    await gradeCard(current.value.id, value, services.value)
    index.value++
    revealed.value = false
    emit('reviewed')
  } catch (cause) {
    reportError('Save review', cause)
    saveError.value = true
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <section aria-labelledby="session-heading">
    <h2 id="session-heading">
      Study session
    </h2>
    <button
      type="button"
      :disabled="loading || saving"
      @click="start"
    >
      {{ queue ? 'Start a new session' : 'Start session' }}
    </button>
    <p
      v-if="loading"
      role="status"
    >
      Preparing your session…
    </p>
    <p
      v-else-if="error"
      role="alert"
    >
      Could not start your session. Please try again.
    </p>
    <p
      v-else-if="queue && queue.length === 0"
      role="status"
    >
      No cards are available for a session right now.
    </p>
    <div v-else-if="queue">
      <p>Session started with {{ queue.length }} {{ queue.length === 1 ? 'card' : 'cards' }}.</p>
      <template v-if="current && note">
        <p>Card {{ index + 1 }} of {{ queue.length }}</p>
        <p>{{ note.front }}</p>
        <button
          v-if="!revealed"
          type="button"
          @click="revealed = true"
        >
          Reveal answer
        </button>
        <div v-else>
          <p>{{ note.back }}</p>
          <p v-if="note.context">
            {{ note.context }}
          </p>
          <p>How well did you remember?</p>
          <button
            v-for="value in (['again', 'hard', 'good', 'easy'] as const)"
            :key="value"
            type="button"
            :disabled="saving"
            @click="grade(value)"
          >
            {{ value.charAt(0).toUpperCase() + value.slice(1) }}
          </button>
          <p
            v-if="saving"
            role="status"
          >
            Saving review…
          </p>
          <p
            v-if="saveError"
            role="alert"
          >
            Could not save your review. Please try again.
          </p>
        </div>
      </template>
      <p
        v-else
        role="status"
      >
        Session complete.
      </p>
    </div>
  </section>
</template>