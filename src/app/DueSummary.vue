<script setup lang="ts">
import { inject, onMounted, onUnmounted, ref } from 'vue'
import { servicesKey } from './providers'
import { reportError } from '../shared/reportError'

const services = inject(servicesKey)
const count = ref<number | null>(null)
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
    const { storage, scheduler, clock } = services.value
    const cards = await storage.readCards()
    const end = new Date(clock.now())
    if (!Number.isFinite(end.getTime())) {
      // noinspection ExceptionCaughtLocallyJS
      throw new Error('Invalid current time')
    }
    end.setHours(23, 59, 59, 999)
    const deadline = end.getTime()
    const total = cards.filter(card => {
      const due = Date.parse(scheduler.dueDate(card.schedulingState))
      if (!Number.isFinite(due)) throw new Error('Invalid due date')
      return due <= deadline
    }).length
    if (current === request) count.value = total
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
    <h2 id="due-heading">
      Cards due today
    </h2>
    <p
      v-if="loading"
      role="status"
    >
      Loading due cards…
    </p>
    <div
      v-else-if="error"
      role="alert"
    >
      <p>Could not load due cards.</p>
      <button
        type="button"
        @click="refresh"
      >
        Try again
      </button>
    </div>
    <p v-else>
      {{ count }} {{ count === 1 ? 'card' : 'cards' }} due by the end of today, including overdue and new cards.
    </p>
  </section>
</template>