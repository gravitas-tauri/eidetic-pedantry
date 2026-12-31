<script setup lang="ts">
import { inject, nextTick, onMounted, onUnmounted, ref } from 'vue'
import { changeCardVisibility, loadStudySnapshot } from '../modules/study'
import { calculateStats } from '../core/stats'
import { servicesKey } from './providers'
import { reportError } from '../shared/reportError'

defineProps<{ suspendedOnly?: boolean }>()
const emit = defineEmits<{ resumed: [] }>()
const saving = ref(false)
const feedback = ref('')
const suspended = ref<{ id: string, label: string }[]>([])
const listHeading = ref<HTMLElement>()
const counts = ref<HTMLElement>()
const services = inject(servicesKey)
const dueCount = ref(0)
const newCount = ref(0)
const learningCount = ref(0)
const totalCount = ref(0)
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
      const notes = new Map(snapshot.notes.map(note => [note.id, note]))
      suspended.value = snapshot.suspended.map(card => {
        const note = notes.get(card.noteId)!
        const label = card.form?.prompt ?? (card.type === 'recognition' ? `${note.targetText} → ${note.meaning}` : `${note.meaning} → ${note.targetText}`)
        return { id: card.id, label }
      })
      dueCount.value = snapshot.dueNow
      newCount.value = snapshot.newCards
      learningCount.value = calculateStats(snapshot.cards, snapshot.reviews, services.value.scheduler, snapshot.now, []).maturity.learning
      totalCount.value = snapshot.cards.length
    }
  } catch (cause) {
    reportError('Load due cards', cause)
    if (current === request) error.value = true
  } finally {
    if (current === request) loading.value = false
  }
}

async function resume(id: string) {
  if (!services?.value || saving.value) return
  saving.value = true
  feedback.value = 'Resuming…'
  try {
    await changeCardVisibility(id, 'resume', services.value)
    emit('resumed')
    feedback.value = 'Card resumed.'
    await refresh()
  } catch (cause) {
    reportError('Resume card', cause)
    feedback.value = 'Could not resume this card. Please try again.'
  } finally {
    saving.value = false
  }
  await nextTick()
  const destination = listHeading.value ?? counts.value
  destination?.focus()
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

function refreshAfterCard() {
  feedback.value = ''
  return refresh()
}

defineExpose({ refresh: refreshAfterCard, saving })
</script>

<template>
  <section
    ref="counts"
    class="card-counts"
    tabindex="-1"
    aria-labelledby="due-heading"
  >
    <h2
      id="due-heading"
    >
      {{ suspendedOnly ? 'Suspended cards' : 'Stats' }}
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
      v-else-if="!suspendedOnly"
      class="muted"
    >
      <span>{{ dueCount }} {{ dueCount === 1 ? 'card' : 'cards' }} due now</span> · <span>{{ newCount }} new {{ newCount === 1 ? 'card' : 'cards' }}</span> · <span>{{ learningCount }} learning</span> · <span>{{ totalCount }} total</span>
    </p>
    <div v-if="suspendedOnly && !error">
      <p
        ref="listHeading"
        tabindex="-1"
      >
        {{ suspended.length ? suspended.length + ' suspended' : loading ? '' : 'No suspended cards.' }}
      </p>
      <p
        v-for="card in suspended"
        :key="card.id"
      >
        {{ card.label }}
        <button
          type="button"
          :disabled="saving"
          :aria-label="'Resume ' + card.label"
          @click="resume(card.id)"
        >
          Resume
        </button>
      </p>
    </div>
    <p
      v-if="feedback"
      role="status"
    >
      {{ feedback }}
    </p>
  </section>
</template>

<style scoped>
.card-counts { padding:var(--space-3); border:1px solid var(--color-line); border-radius:var(--radius-lg); background:var(--color-surface); }
.card-counts h2 { margin:0 0 var(--space-2); font-size:var(--text-sm); }
.card-counts > p:first-of-type { margin:0; }
</style>
