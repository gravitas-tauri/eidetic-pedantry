<script setup lang="ts">
import { computed, useId } from 'vue'
import type { RouteLocationRaw } from 'vue-router'

/**
 * A full-width list row whose trailing cue says what the next tap does.
 * It is a link when it opens a page and a button otherwise. Place rows in an element with class `rows`.
 */
const props = defineProps<{
  title: string
  detail?: string
  disabled?: boolean
  danger?: boolean
} & ({ cue: 'page', to: RouteLocationRaw } | { cue: 'start' | 'choose' | 'dialog', to?: never })>()

// Text presentation keeps the start symbol from becoming an emoji.
const symbols = { page: '›', start: '▶\uFE0E', choose: 'Choose', dialog: '…' }
const actions = { page: '', start: 'Start session', choose: 'Choose word', dialog: '' }
const id = useId()
const titleId = computed(() => props.cue === 'dialog' ? id + '-title' : undefined)
const detailId = computed(() => props.cue === 'dialog' && props.detail ? id + '-detail' : undefined)
const label = computed(() => actions[props.cue]
  ? [actions[props.cue], props.title, props.detail].filter(Boolean).join(' · ')
  : undefined)
</script>

<template>
  <component
    :is="cue === 'page' ? 'RouterLink' : 'button'"
    class="list-row"
    :class="{ [`list-row-${cue}`]: true, 'list-row-danger': danger }"
    v-bind="cue === 'page' ? { to } : { type: 'button', disabled }"
    :aria-label="label"
    :aria-labelledby="titleId"
    :aria-describedby="detailId"
    :aria-haspopup="cue === 'dialog' ? 'dialog' : undefined"
  >
    <span class="list-row-text">
      <span
        :id="titleId"
        class="list-row-title"
      >{{ title }}</span>{{ ' ' }}<span
        v-if="detail"
        :id="detailId"
        class="list-row-detail"
      >{{ detail }}</span>
    </span>
    <span
      class="list-row-cue"
      aria-hidden="true"
    >{{ symbols[cue] }}</span>
  </component>
</template>

<style scoped>
.list-row {
  display: flex; align-items: center; justify-content: space-between; gap: var(--space-3);
  width: 100%; min-height: var(--control-height); padding: var(--space-3) var(--space-4);
  border: 0; border-radius: 0; background: none;
  color: var(--color-brand); font: 600 var(--text-md)/1.3 var(--font-sans); text-align: start; text-decoration: none;
}
.list-row:hover:not(:disabled) { background: var(--color-surface-muted); }
.list-row:focus-visible { outline-offset: -3px; }
.list-row-text { display: grid; gap: 2px; min-width: 0; overflow-wrap: anywhere; }
.list-row-detail { color: var(--color-ink-muted); font-size: var(--text-sm); font-weight: 400; }
.list-row-cue { flex: none; font-size: 1.375rem; line-height: 1; }
.list-row-start .list-row-cue { font-size: 0.9375rem; }
.list-row-choose .list-row-cue { font-size: var(--text-sm); }
.list-row-danger, .list-row-danger .list-row-detail { color: var(--color-danger); }
.list-row-danger, .list-row-danger:hover:not(:disabled) { background: var(--color-danger-soft); }
</style>
