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
const validationAttempted = ref(false)
const frontInvalid = computed(() => validationAttempted.value && !front.value.trim())
const backInvalid = computed(() => validationAttempted.value && !back.value.trim())
const fixedLanguage = computed(() => languages.find((language) => language.code === props.languageCode)?.name ?? props.languageCode)
const dirty = computed(() => Boolean(front.value || back.value || context.value || source.value || (props.languageCode === null && selectedLanguage.value)))

defineExpose({ dirty })

watch(() => props.saved, (saved, wasSaved) => {
  if (saved && !wasSaved) {
    validationAttempted.value = false
    front.value = ''
    back.value = ''
    context.value = ''
    source.value = ''
  }
})

function submit(event: Event) {
  const form = event.currentTarget as HTMLFormElement
  if (props.busy || !form.reportValidity()) return
  validationAttempted.value = true
  if (!front.value.trim() || !back.value.trim()) return
  const languageCode = props.languageCode ?? selectedLanguage.value
  if (!languageCode) return
  emit('submit', { front: front.value, back: back.value, languageCode, context: context.value, source: source.value })
}
</script>

<template>
  <form @submit.prevent="submit">
    <fieldset
      class="form-panel"
      :disabled="busy"
    >
      <legend class="visually-hidden">
        Quick add
      </legend>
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
      <p
        v-else
        class="muted"
      >
        Language: {{ fixedLanguage }}
      </p>
      <label>Front (target language) <textarea
        v-model="front"
        required
        :aria-invalid="frontInvalid ? 'true' : undefined"
        :aria-describedby="frontInvalid ? 'front-error' : undefined"
      /></label>
      <p
        v-if="frontInvalid"
        id="front-error"
        role="alert"
        class="field-error"
      >
        Enter text for the front.
      </p>
      <label>Back (English meaning) <textarea
        v-model="back"
        required
        :aria-invalid="backInvalid ? 'true' : undefined"
        :aria-describedby="backInvalid ? 'back-error' : undefined"
      /></label>
      <p
        v-if="backInvalid"
        id="back-error"
        role="alert"
        class="field-error"
      >
        Enter text for the back.
      </p>
      <label>Context (optional) <textarea v-model="context" /></label>
      <label>Source (optional) <input
        v-model="source"
        type="text"
      ></label>
      <div class="form-actions">
        <button
          type="submit"
          class="button-primary"
        >
          {{ busy ? 'Saving…' : 'Save' }}
        </button>
      </div>
    </fieldset>
    <p
      v-if="error"
      role="alert"
      class="error-text"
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
form > * + * { margin-top: var(--space-3); }
</style>
