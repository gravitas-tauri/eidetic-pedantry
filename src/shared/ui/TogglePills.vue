<script setup lang="ts" generic="Value extends string">
/** A short set of choices that can each be switched on or off. The parent owns the selection. */
defineProps<{
  /** Names the group for screen readers. */
  label: string
  items: readonly { value: Value, label: string, disabled?: boolean }[]
  selected: readonly Value[]
  disabled?: boolean
}>()
const emit = defineEmits<{ toggle: [value: Value] }>()
</script>

<template>
  <div
    class="toggle-pills"
    role="group"
    :aria-label="label"
  >
    <button
      v-for="item in items"
      :key="item.value"
      type="button"
      :aria-pressed="selected.includes(item.value)"
      :disabled="disabled || item.disabled"
      @click="emit('toggle', item.value)"
    >
      {{ item.label }}
    </button>
  </div>
</template>

<style scoped>
.toggle-pills { display: flex; flex-wrap: wrap; gap: 6px; }
.toggle-pills button { min-height: 44px; padding: 0 var(--space-3); border-radius: 24px; font-size: var(--text-sm); }
.toggle-pills button[aria-pressed='true'] { background: var(--color-brand); color: var(--color-on-brand); }
/* The empty alternative text keeps the tick out of the accessible name. */
.toggle-pills button[aria-pressed='true']::before { content: '✓' / ''; color: var(--color-accent); }
</style>
