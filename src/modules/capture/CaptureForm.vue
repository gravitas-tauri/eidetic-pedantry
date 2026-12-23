<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import { languages, languageName, validPair, type LanguagePair } from '../../core/model'
import { parseNoteTags } from '../../core/model/noteTags'
import LanguageChoices from '../../shared/LanguageChoices.vue'
import type { CaptureInput } from './index'

const props = defineProps<{
  pair: LanguagePair | null
  busy: boolean
  error: string | null
  saved: boolean
  cardDefaults?: readonly ('recognition' | 'production')[]
  selectionVersion?: number
}>()

const emit = defineEmits<{ submit: [payload: CaptureInput] }>()
const choices = ref({ targetLanguageCode: '', baseLanguageCode: '' })
const selected = computed(() => props.pair ?? choices.value)
const target = ref<HTMLTextAreaElement>()
const targetText = ref('')
const meaning = ref('')
const context = ref('')
const source = ref('')
const tags = ref('')
const cardTypes = ref<('recognition' | 'production')[]>([...(props.cardDefaults ?? ['recognition'])])
const validationAttempted = ref(false)
const targetInvalid = computed(() => validationAttempted.value && !targetText.value.trim())
const meaningInvalid = computed(() => validationAttempted.value && !meaning.value.trim())
const dirty = computed(() => Boolean(targetText.value || meaning.value || context.value || source.value || tags.value ||
  (!props.pair && (choices.value.targetLanguageCode || choices.value.baseLanguageCode)) ||
  JSON.stringify(cardTypes.value) !== JSON.stringify(props.cardDefaults ?? ['recognition'])))

watch(() => props.selectionVersion, () => {
  cardTypes.value = [...(props.cardDefaults ?? ['recognition'])]
})

watch(() => props.busy, busy => {
  if (!busy && props.error) void nextTick(() => target.value?.focus())
})

defineExpose({ dirty })

watch(() => props.saved, (saved, wasSaved) => {
  if (saved && !wasSaved) {
    void nextTick(() => target.value?.focus())
    validationAttempted.value = false
    targetText.value = ''
    meaning.value = ''
    context.value = ''
    source.value = ''
    tags.value = ''
    cardTypes.value = [...(props.cardDefaults ?? ['recognition'])]
  }
})

function submit(event: Event) {
  const form = event.currentTarget as HTMLFormElement
  if (props.busy) return
  validationAttempted.value = true
  const { targetLanguageCode, baseLanguageCode } = selected.value
  if (!validPair(selected.value)) {
    form.querySelectorAll('select')[targetLanguageCode ? 1 : 0]?.focus()
    return
  }
  if (!targetText.value.trim() || !meaning.value.trim()) {
    form.querySelectorAll('textarea')[targetText.value.trim() ? 1 : 0]?.focus()
    return
  }
  if (!cardTypes.value.length) {
    form.querySelector<HTMLInputElement>('input[value="recognition"]')?.focus()
    return
  }
  emit('submit', { targetText: targetText.value, meaning: meaning.value, targetLanguageCode, baseLanguageCode, context: context.value, source: source.value, ...(tags.value && { tags: parseNoteTags(tags.value) }), cardTypes: [...cardTypes.value] })
}
</script>

<template>
  <form
    novalidate
    @submit.prevent="submit"
  >
    <fieldset
      class="form-panel"
      :disabled="busy"
    >
      <legend class="visually-hidden">
        Quick add
      </legend>
      <template v-if="!pair">
        <p>Choose two different languages. They stay fixed after the first save.</p>
        <LanguageChoices
          v-model="choices"
          :languages="languages"
        />
        <p
          v-if="validationAttempted && !validPair(selected)"
          role="alert"
        >
          Choose two different languages.
        </p>
      </template>
      <label>Target text{{ selected.targetLanguageCode ? ' (' + languageName(selected.targetLanguageCode) + ')' : '' }} <textarea
        ref="target"
        v-model="targetText"
        :lang="selected.targetLanguageCode || undefined"
        required
        :aria-invalid="targetInvalid ? 'true' : undefined"
        :aria-describedby="targetInvalid ? 'targetText-error' : undefined"
      /></label>
      <p
        v-if="targetInvalid"
        id="targetText-error"
        role="alert"
        class="field-error"
      >
        Enter target text.
      </p>
      <label>Meaning{{ selected.baseLanguageCode ? ' (' + languageName(selected.baseLanguageCode) + ')' : '' }} <textarea
        v-model="meaning"
        :lang="selected.baseLanguageCode || undefined"
        required
        :aria-invalid="meaningInvalid ? 'true' : undefined"
        :aria-describedby="meaningInvalid ? 'meaning-error' : undefined"
      /></label>
      <p
        v-if="meaningInvalid"
        id="meaning-error"
        role="alert"
        class="field-error"
      >
        Enter a meaning.
      </p>
      <label>Context (optional) <textarea v-model="context" /></label>
      <label>Source (optional) <input
        v-model="source"
        type="text"
      ></label>
      <label>Note tags (one per line, optional) <textarea v-model="tags" /></label>
      <fieldset>
        <legend>Card types</legend>
        <label class="check-choice"><input
          v-model="cardTypes"
          type="checkbox"
          value="recognition"
        > Recognition</label>
        <label class="check-choice"><input
          v-model="cardTypes"
          type="checkbox"
          value="production"
        > Production</label>
        <p
          v-if="validationAttempted && !cardTypes.length"
          role="alert"
        >
          Choose at least one card type.
        </p>
      </fieldset>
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
