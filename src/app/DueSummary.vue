<script setup lang="ts">
import { inject, onMounted, onUnmounted, ref } from 'vue'
import { loadStudySnapshot } from '../modules/study'
import { servicesKey } from './providers'
import { reportError } from '../shared/reportError'

const services = inject(servicesKey)
const dueCount = ref(0)
const newCount = ref(0)
const loading = ref(true)
const error = ref(false)
let request = 0
let timer: ReturnType<typeof setInterval> | undefined

async function refresh() {
  const current = ++request
  loading.value = true
  error.value = false
  try {
    if (!services?.value) {
      // noinspection ExceptionCaughtLocallyJS
      throw new Error('Services unavailable')
    }
    const snapshot = await loadStudySnapshot(services.value)
    if (current === request) {
      dueCount.value = snapshot.dueNow
      newCount.value = snapshot.newCards
    }
  } catch (cause) {
    reportError('Load due cards', cause)
    if (current === request) error.value = true
  } finally {
    if (current === request) loading.value = false
  }
}

function onVisibilityChange() {
  if (document.visibilityState === 'visible') void refresh()
}

onMounted(() => {
  void refresh()
  document.addEventListener('visibilitychange', onVisibilityChange)
  timer = setInterval(() => { void refresh() }, 60_000)
})
onUnmounted(() => {
  request++
  document.removeEventListener('visibilitychange', onVisibilityChange)
  clearInterval(timer)
})

defineExpose({ refresh })
</script>

<template>
  <section aria-labelledby="due-heading">
    <h2
      id="due-heading"
      class="visually-hidden"
    >
      Card counts
    </h2>
    <p
      v-if="loading"
      role="status"
      class="muted"
    >
      Loading card counts…
    </p>
    <div
      v-else-if="error"
      role="alert"
    >
      <p>Could not load card counts.</p>
      <button
        type="button"
        @click="refresh"
      >
        Try again
      </button>
    </div>
    <p
      v-else
      class="muted"
    >
      <span>{{ dueCount }} {{ dueCount === 1 ? 'card' : 'cards' }} due now</span> · <span>{{ newCount }} new {{ newCount === 1 ? 'card' : 'cards' }}</span>
    </p>
  </section>
</template>
