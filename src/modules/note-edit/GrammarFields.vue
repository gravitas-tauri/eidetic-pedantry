<script setup lang="ts">
import type { GrammarField, NoteGrammar } from '../../core/grammar'

defineProps<{ fields: readonly GrammarField[] }>()
const grammar = defineModel<NoteGrammar>()

function change(field: GrammarField, event: Event) {
  const value = (event.target as HTMLSelectElement).value
  const next = { ...grammar.value }
  if (value) Object.assign(next, { [field.key]: value })
  else delete next[field.key]
  grammar.value = Object.keys(next).length ? next : undefined
}
</script>

<template>
  <fieldset class="grammar">
    <legend>Word (optional)</legend>
    <label
      v-for="field in fields"
      :key="field.key"
    >
      {{ field.label }}
      <select
        :value="grammar?.[field.key] ?? ''"
        @change="change(field, $event)"
      >
        <option value="">Not specified</option>
        <option
          v-for="(label, value) in field.choices"
          :key="value"
          :value="value"
        >
          {{ label }}
        </option>
      </select>
    </label>
  </fieldset>
</template>

<style scoped>
.grammar {
  display: grid; grid-template-columns: repeat(auto-fit, minmax(min(13rem, 100%), 1fr));
  min-width: 0; gap: var(--space-3);
}
.grammar legend { padding: 0 0 var(--space-2); font-weight: 600; }
.grammar label { min-width: 0; margin: 0; }
</style>
