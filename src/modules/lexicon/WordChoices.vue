<script setup lang="ts">
import { computed, onBeforeUpdate, onUpdated, ref } from 'vue'
import { languagePack, type NoteGrammar } from '../../core/grammar'
import { contradictedHints } from '../../core/lexicon/decision'
import type { Lexeme } from '../../core/lexicon'
import ListRow from '../../shared/ui/ListRow.vue'
import { describe } from './linking'

const props = defineProps<{
  language: string, text: string, grammar?: NoteGrammar, hints?: NoteGrammar,
  choices: Lexeme[], selected?: Lexeme, pending?: boolean,
}>()
const emit = defineEmits<{ choose: [id: string], remove: [grammar?: NoteGrammar] }>()
const pack = computed(() => languagePack(props.language)!)
const fields = computed(() => pack.value.fields.filter(field => props.hints?.[field.key]))

// Reordering moves the focused row in the document, which drops its focus.
const rows = ref<HTMLElement>()
let focused: HTMLElement | undefined
onBeforeUpdate(() => {
  const active = document.activeElement
  focused = active instanceof HTMLElement && rows.value?.contains(active) ? active : undefined
})
onUpdated(() => {
  if (focused?.isConnected && document.activeElement === document.body) focused.focus({ preventScroll: true })
  focused = undefined
})

function removed(word: Lexeme) {
  const keys = contradictedHints(pack.value, { targetText: props.text, grammar: props.grammar }, word)
  return pack.value.fields.filter(field => keys.has(field.key))
    .map(field => field.label + ' (' + field.choices[props.grammar![field.key]!] + ')').join(', ')
}

function remove(key: keyof NoteGrammar) {
  const next = { ...props.hints }
  delete next[key]
  emit('remove', Object.keys(next).length ? next : undefined)
}
</script>

<template>
  <div
    v-for="field in fields"
    :key="field.key"
    class="hint"
  >
    {{ field.label }} · {{ field.choices[hints![field.key]!] }}
    <button
      type="button"
      class="button-danger-quiet"
      :aria-label="'Delete ' + field.label + ' hint'"
      :disabled="pending"
      @click="remove(field.key)"
    >
      Delete
    </button>
  </div>
  <p
    v-if="selected && removed(selected)"
    role="status"
  >
    Saving removes these hints: {{ removed(selected) }}.
  </p>
  <div
    v-if="choices.length"
    ref="rows"
    class="rows"
  >
    <ListRow
      v-for="word in choices"
      :key="word.id"
      cue="choose"
      :title="describe(word)"
      :detail="removed(word) ? 'Removes hints: ' + removed(word) : undefined"
      :disabled="pending"
      @click="emit('choose', word.id)"
    />
  </div>
</template>

<style scoped>
.hint { display: flex; align-items: center; justify-content: space-between; gap: var(--space-2); }
</style>
