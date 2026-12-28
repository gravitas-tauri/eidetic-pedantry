<script setup lang="ts">
import { computed } from 'vue'
import type { Lexeme } from '../../core/lexicon'
import { grammarWarnings, resolveGrammar, type LanguagePack, type GrammarField, type NoteGrammar } from '../../core/grammar'

const props = defineProps<{ pack: LanguagePack, text: string, word?: Lexeme, evidence?: Lexeme }>()
const grammar = defineModel<NoteGrammar>()

const visibleFields = computed(() => props.pack.fields.filter(field =>
  field.key === 'pos' || grammar.value?.[field.key] ||
  (grammar.value?.pos ?? props.word?.pos) === (['separable', 'reflexive'].includes(field.key) ? 'verb' : 'noun'),
))

const warnings = computed(() => grammarWarnings(props.pack, props.text, grammar.value, props.evidence))
const resolved = computed(() => resolveGrammar(props.pack.fields, grammar.value, props.word))

function inheritedLabel(field: GrammarField) {
  const value = resolved.value.defaults[field.key]
  return value && field.choices[value]
}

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
    <legend class="visually-hidden">
      Word (optional)
    </legend>
    <label
      v-for="field in visibleFields"
      :key="field.key"
    >
      {{ field.label }}
      <select
        :value="grammar?.[field.key] ?? ''"
        @change="change(field, $event)"
      >
        <option value="">
          {{ inheritedLabel(field) ? inheritedLabel(field) + ' (from linked word)' : 'Not specified' }}
        </option>
        <option
          v-for="(label, value) in field.choices"
          :key="value"
          :value="value"
        >
          {{ label }}
        </option>
      </select>
      <span
        v-if="warnings.has(field.key)"
        role="status"
        class="warning"
      >Check the link. {{ warnings.get(field.key) }}</span>
    </label>
  </fieldset>
</template>

<style scoped>
.grammar {
  display: grid; grid-template-columns: repeat(auto-fit, minmax(min(9rem, 100%), 1fr));
  align-items: start; min-width: 0; gap: var(--space-3);
}
.grammar label:first-of-type { grid-column: 1 / -1; }
.warning { font-weight: 400; }
.grammar select { min-width: 0; text-overflow: ellipsis; }
.grammar label { min-width: 0; margin: 0; }
</style>
