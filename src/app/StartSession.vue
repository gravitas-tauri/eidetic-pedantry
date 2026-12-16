<script setup lang="ts">
import { inject, ref, shallowRef } from 'vue'
import type { Card } from '../core/model'
import { startSession } from '../modules/study'
import { servicesKey } from './providers'
import { reportError } from './reportError'

const services = inject(servicesKey)
const queue = shallowRef<readonly Card[] | null>(null)
const loading = ref(false)
const error = ref(false)

async function start() {
  if (loading.value) return
  loading.value = true
  error.value = false
  queue.value = null
  try {
    if (!services?.value) {
      // noinspection ExceptionCaughtLocallyJS
      throw new Error('Services unavailable')
    }
    queue.value = await startSession(services.value)
  } catch (cause) {
    reportError('Start session', cause)
    error.value = true
  } finally {
    loading.value = false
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
      :disabled="loading"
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
      v-else-if="queue"
      role="status"
    >
      <p>Session started with {{ queue.length }} {{ queue.length === 1 ? 'card' : 'cards' }}.</p>
      <p>Card review is not available yet.</p>
    </div>
  </section>
</template>