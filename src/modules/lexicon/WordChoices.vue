<script setup lang="ts">
import { ref, watch } from 'vue'
import { describe } from './linking'
import type { Lexeme } from '../../core/lexicon'

const props = defineProps<{ choices: Lexeme[], current?: string, pending: boolean }>()
defineEmits<{ link: [id: string] }>()
const selected = ref('')
const button = ref<HTMLButtonElement>()
watch(() => props.choices, choices => {
  selected.value = choices.find(item => item.id === props.current)?.id ?? choices[0]?.id ?? ''
}, { immediate: true })
defineExpose({ focus: () => button.value?.focus() })
</script>

<template>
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
      <span>{{ describe(item) }}</span>
    </label>
    <div class="form-actions">
      <button
        ref="button"
        class="button-primary"
        type="button"
        @click="$emit('link', selected)"
      >
        Link
      </button>
      <slot />
    </div>
  </fieldset>
</template>

<style scoped>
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
</style>
