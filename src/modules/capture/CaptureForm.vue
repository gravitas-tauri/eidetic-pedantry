<script setup lang="ts">
import { computed, ref, watch } from 'vue'

const props = defineProps<{
  languageCode: string | null
  busy: boolean
  error: string | null
  saved: boolean
}>()

const emit = defineEmits<{
  submit: [payload: { front: string; back: string; languageCode: string; context: string; source: string }]
}>()

const languages = [
  { code: 'fr', name: 'French' },
  { code: 'de', name: 'German' },
  { code: 'es', name: 'Spanish' },
  { code: 'it', name: 'Italian' },
]
const selectedLanguage = ref('')
const front = ref('')
const back = ref('')
const context = ref('')
const source = ref('')
const fixedLanguage = computed(() => languages.find((language) => language.code === props.languageCode)?.name ?? props.languageCode)

watch(() => props.saved, (saved, wasSaved) => {
  if (saved && !wasSaved) {
    front.value = ''
    back.value = ''
    context.value = ''
    source.value = ''
  }
})

function submit(event: Event) {
  const form = event.currentTarget as HTMLFormElement
  if (props.busy || !form.reportValidity()) return
  const languageCode = props.languageCode ?? selectedLanguage.value
  if (!languageCode) return
  emit('submit', { front: front.value, back: back.value, languageCode, context: context.value, source: source.value })
}
</script>

<template>
  <form @submit.prevent="submit">
    <fieldset :disabled="busy">
      <legend>Quick add</legend>
      <p v-if="languageCode === null">
        Choose the language for your default deck. It cannot be changed here later.
      </p>
      <label v-if="languageCode === null">
        Language
        <select
          v-model="selectedLanguage"
          required
        >
          <option
            value=""
            disabled
          >Choose a language</option>
          <option
            v-for="language in languages"
            :key="language.code"
            :value="language.code"
          >{{ language.name }}</option>
        </select>
      </label>
      <p v-else>
        Language: {{ fixedLanguage }}
      </p>
      <label>Front (target language) <textarea
        v-model="front"
        required
      /></label>
      <label>Back (English meaning) <textarea
        v-model="back"
        required
      /></label>
      <label>Context (optional) <textarea v-model="context" /></label>
      <label>Source (optional) <input
        v-model="source"
        type="text"
      ></label>
      <button type="submit">
        {{ busy ? 'Saving…' : 'Save' }}
      </button>
    </fieldset>
    <p
      v-if="error"
      role="alert"
    >
      {{ error }}
    </p>
    <p
      v-if="saved && !error"
      role="status"
    >
      Saved.
    </p>
    <p
      v-else-if="busy"
      role="status"
    >
      Saving…
    </p>
  </form>
</template>

<style scoped>
fieldset {
  display: grid;
  gap: 1rem;
  min-width: 0;
}
label {
  display: grid;
  gap: 0.25rem;
}
input, select, textarea {
  box-sizing: border-box;
  width: 100%;
  max-width: 100%;
  font: inherit;
}
button {
  justify-self: start;
  font: inherit;
}
</style>