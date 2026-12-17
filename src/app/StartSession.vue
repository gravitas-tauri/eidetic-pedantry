<script setup lang="ts">
import { computed, inject, nextTick, ref, shallowRef } from 'vue'
import type { Card, Grade, Note } from '../core/model'
import { gradeCard, startSession } from '../modules/study'
import { servicesKey } from './providers'
import { reportError } from '../shared/reportError'

const services = inject(servicesKey)
const queue = shallowRef<readonly Card[] | null>(null)
const notes = shallowRef<readonly Note[]>([])
const index = ref(0)
const revealed = ref(false)
const saving = ref(false)
const saveError = ref(false)
const loading = ref(false)
const error = ref(false)
const counts = ref<Record<Grade, number>>({ again: 0, hard: 0, good: 0, easy: 0 })
const ended = ref(false)
const startButton = ref<HTMLButtonElement | null>(null)
const revealButton = ref<HTMLButtonElement | null>(null)
const summary = ref<HTMLElement | null>(null)
const emit = defineEmits<{ reviewed: [] }>()
const current = computed(() => queue.value?.[index.value])
const note = computed(() => notes.value.find(item => item.id === current.value?.noteId))
const showingSummary = computed(() => !!queue.value?.length && (ended.value || !current.value))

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
    counts.value = { again: 0, hard: 0, good: 0, easy: 0 }
    ended.value = false
    revealed.value = false
    saveError.value = false
    queue.value = cards
  } catch (cause) {
    reportError('Start session', cause)
    error.value = true
  } finally {
    loading.value = false
  }
  if (current.value) {
    await nextTick()
    revealButton.value?.focus()
  }
}

async function grade(value: Grade) {
  if (!services?.value || !current.value || !revealed.value || saving.value) return
  saving.value = true
  saveError.value = false
  try {
    await gradeCard(current.value.id, value, services.value)
    counts.value[value]++
    index.value++
    revealed.value = false
    emit('reviewed')
    if (!current.value) {
      await nextTick()
      summary.value?.focus()
    }
  } catch (cause) {
    reportError('Save review', cause)
    saveError.value = true
  } finally {
    saving.value = false
  }
}

async function reset() {
  queue.value = null
  notes.value = []
  index.value = 0
  counts.value = { again: 0, hard: 0, good: 0, easy: 0 }
  ended.value = false
  revealed.value = false
  saveError.value = false
  await nextTick()
  startButton.value?.focus()
}

async function end() {
  if (saving.value || !current.value) return
  if (index.value === 0) {
    await reset()
  } else {
    ended.value = true
    await nextTick()
    summary.value?.focus()
  }
}
</script>

<template>
  <section aria-labelledby="session-heading">
    <h2 id="session-heading">
      Study session
    </h2>
    <button
      v-if="!current && !showingSummary"
      ref="startButton"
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
    <div
      v-else-if="showingSummary && queue"
      ref="summary"
      role="status"
      tabindex="-1"
    >
      <h3>{{ ended ? 'Session ended' : 'Session complete' }}</h3>
      <p>You reviewed {{ index }} of {{ queue.length }} cards.</p>
      <p>Again {{ counts.again }} · Hard {{ counts.hard }} · Good {{ counts.good }} · Easy {{ counts.easy }}</p>
      <p v-if="ended">
        {{ queue.length - index }} {{ queue.length - index === 1 ? 'card was' : 'cards were' }} not reviewed.
      </p>
      <button
        type="button"
        @click="reset"
      >
        Done
      </button>
    </div>
    <div v-else-if="queue">
      <p>Session started with {{ queue.length }} {{ queue.length === 1 ? 'card' : 'cards' }}.</p>
      <template v-if="current && note && !ended">
        <p>Card {{ index + 1 }} of {{ queue.length }}</p>
        <p>{{ note.front }}</p>
        <button
          type="button"
          :disabled="saving"
          @click="end"
        >
          End session
        </button>
        <button
          v-if="!revealed"
          ref="revealButton"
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
    </div>
  </section>
</template>