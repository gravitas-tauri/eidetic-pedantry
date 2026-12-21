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
    class="form-panel"
    :disabled="pending"
  >
    <legend>Link to a word?</legend>
    <label
      v-for="item in choices"
      :key="item.id"
    >
      <input
        v-model="selected"
        type="radio"
        name="word"
        :value="item.id"
      >
      {{ describe(item) }}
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
label { display: flex; align-items: center; gap: .6rem; overflow-wrap: anywhere; }
input[type=radio] { width: auto; min-height: 1.5rem; }
</style>
