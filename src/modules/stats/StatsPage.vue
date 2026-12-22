<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref, shallowRef } from 'vue'
import { MATURE_DAYS, RETENTION_DAYS } from '../../core/stats'
import { reportError } from '../../shared/reportError'
import type { StudyServices } from '../study'
import { loadStats } from './load'
import type { StatsReport } from './load'

const props = defineProps<{ services: StudyServices }>()

const report = shallowRef<StatsReport | null>(null)
const error = ref(false)
const root = ref<HTMLElement | null>(null)
const status = ref<HTMLElement | null>(null)
/** The first heading, message or Try again of the outcome being shown. */
const outcome = ref<HTMLElement | null>(null)
let request = 0

const retention = computed(() => report.value!.stats.retention)
const maturity = computed(() => report.value!.stats.maturity)
const forecast = computed(() => report.value!.stats.forecast)
const busiest = computed(() => Math.max(...forecast.value.days))

const hasFocus = () => !!root.value?.contains(document.activeElement)

/** Figures already on screen stay there while they are read again. */
async function load(retrying = false) {
  const current = ++request
  if (error.value) {
    const moveFocus = retrying || hasFocus()
    error.value = false
    await nextTick()
    if (current !== request) return
    if (moveFocus) status.value?.focus()
  }
  let next: StatsReport | null = null
  try {
    next = await loadStats(props.services)
  } catch (cause) {
    reportError('Load stats', cause)
  }
  if (current !== request) return
  const hadFocus = hasFocus()
  report.value = next
  error.value = !next
  await nextTick()
  // Only step in when the focused element has gone, and leave focus elsewhere alone.
  if (current === request && hadFocus && !hasFocus()) outcome.value?.focus()
}

function onVisibilityChange() {
  if (document.visibilityState === 'visible') void load()
}

onMounted(() => {
  void load()
  document.addEventListener('visibilitychange', onVisibilityChange)
})
onUnmounted(() => {
  request++
  document.removeEventListener('visibilitychange', onVisibilityChange)
})
</script>

<template>
  <div
    ref="root"
    class="stats"
  >
    <div
      v-if="error"
      role="alert"
      class="panel"
    >
      <p>Could not load stats.</p>
      <button
        ref="outcome"
        type="button"
        @click="load(true)"
      >
        Try again
      </button>
    </div>
    <p
      v-else-if="!report"
      ref="status"
      role="status"
      tabindex="-1"
      class="muted"
    >
      Loading stats…
    </p>
    <div
      v-else-if="report.empty"
      class="panel"
    >
      <p
        ref="outcome"
        tabindex="-1"
      >
        {{ report.empty === 'noCards' ? 'Add a note to start studying.' : 'No cards match your settings.' }}
      </p>
      <RouterLink
        v-if="report.empty === 'noCards'"
        class="button button-primary"
        :to="{ name: 'note-add' }"
      >
        Add a note
      </RouterLink>
      <RouterLink
        v-else
        class="button"
        :to="{ name: 'settings' }"
      >
        Settings
      </RouterLink>
    </div>
    <template v-else>
      <section
        class="panel"
        aria-labelledby="retention-heading"
      >
        <h2
          id="retention-heading"
          ref="outcome"
          tabindex="-1"
        >
          Retention
        </h2>
        <template v-if="retention.measured">
          <p class="figure">
            {{ Math.round(100 * retention.remembered / retention.measured) }}%
          </p>
          <p>
            You remembered {{ retention.remembered }} of {{ retention.measured }} {{ retention.measured === 1 ? 'review' : 'reviews' }} in the last {{ RETENTION_DAYS }} days.
          </p>
        </template>
        <p v-else>
          Not enough reviews yet.
        </p>
        <p class="muted">
          Counts reviews at least a day after the card's previous one.
        </p>
      </section>
      <section
        class="panel"
        aria-labelledby="maturity-heading"
      >
        <h2 id="maturity-heading">
          Cards
        </h2>
        <ul class="maturity">
          <li><span class="figure">{{ maturity.newCards }}</span> new</li>
          <li><span class="figure">{{ maturity.learning }}</span> learning</li>
          <li><span class="figure">{{ maturity.mature }}</span> mature</li>
        </ul>
        <p class="muted">
          Mature cards have an interval of {{ MATURE_DAYS }} days or more.
        </p>
      </section>
      <section
        class="panel"
        aria-labelledby="forecast-heading"
      >
        <h2 id="forecast-heading">
          Upcoming reviews
        </h2>
        <template v-if="maturity.learning + maturity.mature">
          <table aria-labelledby="forecast-heading">
            <thead class="visually-hidden">
              <tr>
                <th scope="col">
                  Day
                </th>
                <th scope="col">
                  Cards
                </th>
              </tr>
            </thead>
            <tbody>
              <tr
                v-for="(count, i) in forecast.days"
                :key="i"
              >
                <th scope="row">
                  {{ report.dayLabels[i] }}
                </th>
                <td>
                  <div class="value">
                    <span
                      class="track"
                      aria-hidden="true"
                    ><span
                      v-if="count"
                      class="bar"
                      :style="{ width: `${100 * count / busiest}%` }"
                    /></span>
                    <span class="count">{{ count }}</span>
                  </div>
                </td>
              </tr>
              <tr>
                <th scope="row">
                  Later
                </th>
                <td>
                  <div class="value">
                    <span class="count">{{ forecast.later }}</span>
                  </div>
                </td>
              </tr>
            </tbody>
          </table>
          <p class="muted">
            Today includes overdue cards. New cards are not included.
          </p>
        </template>
        <p v-else>
          No reviews scheduled yet.
        </p>
      </section>
    </template>
  </div>
</template>

<style scoped>
.stats { display: grid; gap: var(--space-3); }
.stats > * { min-width: 0; }
.stats .panel { display: grid; gap: var(--space-2); justify-items: start; }
.stats .panel > :is(table, ul) { justify-self: stretch; }
.figure { font-size: var(--text-xl); font-weight: 600; line-height: 1.2; }
.maturity { list-style: none; padding: 0; display: grid; grid-template-columns: repeat(3, 1fr); gap: var(--space-2); }
.maturity .figure { display: block; }
table { width: 100%; border-collapse: collapse; }
tbody th { width: 1%; padding: var(--space-1) var(--space-3) var(--space-1) 0; font-weight: 400; text-align: start; white-space: nowrap; }
td { padding: var(--space-1) 0; }
.value { display: flex; align-items: center; justify-content: flex-end; gap: var(--space-3); }
.track { flex: 1; min-width: 0; border-inline-start: 1px solid var(--color-line); }
.bar { display: block; height: 14px; min-width: 2px; border-radius: 0 4px 4px 0; background: var(--color-brand); }
.count { min-width: 3ch; text-align: end; font-variant-numeric: tabular-nums; }
</style>
