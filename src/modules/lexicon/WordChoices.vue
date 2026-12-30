<script setup lang="ts">
import { languagePack, type NoteGrammar } from '../../core/grammar'
import { contradictedHints } from '../../core/lexicon/decision'
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { describe } from './linking'
import type { Lexeme } from '../../core/lexicon'

const props = defineProps<{ language?: string, grammar?: NoteGrammar, title: string, meaning?: string, choices: Lexeme[], current?: string, pending: boolean }>()
const emit = defineEmits<{ link: [id: string], cancel: [] }>()
const dialog = ref<HTMLDialogElement>()
onMounted(() => {
  const element = dialog.value!
  if (element.showModal) element.showModal()
  else element.open = true
  if (button.value) button.value.focus()
  else element.querySelector<HTMLElement>('button, a')?.focus()
})
onBeforeUnmount(() => dialog.value?.close?.())
const selected = ref('')
const button = ref<HTMLButtonElement>()
watch(() => props.choices, choices => {
  selected.value = choices.find(item => item.id === props.current)?.id ?? choices[0]?.id ?? ''
}, { immediate: true })
function removed(word: Lexeme) {
  const pack = props.language && languagePack(props.language)
  if (!pack || !props.grammar) return ''
  return [...contradictedHints(pack, { targetText: props.title, grammar: props.grammar }, word)].join(', ')
}
defineExpose({ focus: () => button.value?.focus() })
</script>

<template>
  <dialog
    ref="dialog"
    aria-label="Choose a lexeme"
    @cancel.prevent="!pending && emit('cancel')"
  >
    <slot name="header" />
    <h2>{{ title }}</h2>
    <p
      v-if="meaning"
      class="muted"
    >
      {{ meaning }}
    </p>
    <slot name="description" />
    <fieldset
      class="word-choices"
      :disabled="pending"
    >
      <legend class="visually-hidden">
        Link to a word?
      </legend>
      <label
        v-for="item in choices"
        :key="item.id"
        class="word-choice"
        :class="{ selected: selected === item.id }"
      >
        <input
          v-model="selected"
          type="radio"
          name="word"
          :value="item.id"
        >
        <span>
          {{ describe(item) }}
          <small v-if="removed(item)">Removes hints · {{ removed(item) }}</small>
        </span>
      </label>
      <div class="form-actions">
        <button
          v-if="choices.length"
          ref="button"
          class="button-primary"
          type="button"
          @click="$emit('link', selected)"
        >
          Link
        </button>
        <slot>
          <button
            type="button"
            @click="emit('cancel')"
          >
            Cancel
          </button>
        </slot>
      </div>
    </fieldset>
    <slot name="footer" />
  </dialog>
</template>

<style scoped>
dialog {
  width: min(28rem, 92vw); max-height: 88dvh; padding: var(--space-4); margin: auto;
  color: var(--color-ink); background: var(--color-surface); border: 1px solid var(--color-line);
  border-radius: var(--radius-md); overflow-wrap: anywhere;
}
dialog h2 { margin-top: var(--space-2); font-size: var(--text-lg); }
dialog::backdrop { background: rgb(23 43 37 / 0.45); }
.form-actions { display: flex; flex-wrap: wrap; gap: var(--space-2); }

.word-choices { display: grid; min-width: 0; gap: var(--space-2); margin-top: var(--space-5); }
.word-choices .word-choice {
  display: flex; align-items: center; gap: var(--space-3);
  min-height: var(--control-height); padding: var(--space-4);
  border: 1px solid var(--color-line); border-radius: var(--radius-md);
  background: var(--color-surface); cursor: pointer;
  font-size: var(--text-md); font-weight: 400; overflow-wrap: anywhere;
}
.word-choice.selected { border-color: var(--color-brand); background: var(--color-surface-muted); }
.word-choice input[type=radio] {
  flex: none; width: 1.125rem; height: 1.125rem; min-height: 0;
  margin: 0; padding: 0; accent-color: var(--color-brand);
}
.form-actions { margin-top: var(--space-2); }
.form-actions > button, .form-actions :slotted(button) { flex: 1 1 5rem; padding-inline: var(--space-2); }
</style>
