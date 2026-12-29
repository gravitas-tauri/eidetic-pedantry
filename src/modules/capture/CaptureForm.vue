<script setup lang="ts">
import { computed, nextTick, ref, shallowRef, useId, watch } from 'vue'
import { languages, languageName, validPair, type LanguagePair } from '../../core/model'
import { parseNoteTags } from '../../core/model/noteTags'
import FormHeaderActions from '../../shared/ui/FormHeaderActions.vue'
import LanguageChoices from '../../shared/LanguageChoices.vue'
import { languagePack, type NoteGrammar } from '../../core/grammar'
import type { Lexicon } from '../../core/ports/Lexicon'
import { DraftWord } from '../lexicon'
import { GrammarFields, NoteDetails } from '../note-edit'
import type { ImportCheck, CaptureInput } from './index'

const props = defineProps<{
  pair: LanguagePair | null
  busy: boolean
  error: string | null
  saved: boolean
  lexicon?: Lexicon
}>()

const emit = defineEmits<{ submit: [payload: CaptureInput], cancel: [] }>()
const formId = useId()
const choices = ref({ targetLanguageCode: '', baseLanguageCode: '' })
const selected = computed(() => props.pair ?? choices.value)
const target = ref<HTMLTextAreaElement>()
const targetText = ref('')
const meaning = ref('')
const context = ref('')
const source = ref('')
const tags = ref('')
const grammar = shallowRef<NoteGrammar>()
const check = shallowRef<ImportCheck>()
const word = computed(() => check.value?.candidates.find(item => item.id === check.value?.selectedId))
const pack = computed(() => languagePack(selected.value.targetLanguageCode))
const validationAttempted = ref(false)
const targetInvalid = computed(() => validationAttempted.value && !targetText.value.trim())
const meaningInvalid = computed(() => validationAttempted.value && !meaning.value.trim())
const dirty = computed(() => Boolean(targetText.value || meaning.value || context.value || source.value || tags.value ||
  (!props.pair && (choices.value.targetLanguageCode || choices.value.baseLanguageCode)) ||
  grammar.value || check.value))

watch(() => selected.value.targetLanguageCode, () => {
  grammar.value = undefined
  check.value = undefined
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
    grammar.value = undefined
    check.value = undefined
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
  emit('submit', { targetText: targetText.value, meaning: meaning.value, targetLanguageCode, baseLanguageCode, context: context.value, source: source.value, ...(tags.value && { tags: parseNoteTags(tags.value) }), cardTypes: ['recognition', 'production'], ...(grammar.value && { grammar: grammar.value }), ...(check.value && { check: check.value }) })
}
</script>

<template>
  <form
    :id="formId"
    novalidate
    @submit.prevent="submit"
  >
    <fieldset
      class="form-panel note-fields"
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
      <DraftWord
        v-if="pack && lexicon"
        v-model="check"
        :language="pack.code"
        :text="targetText"
        :meaning="meaning"
        :grammar="grammar"
        :lexicon="lexicon"
      />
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
      <GrammarFields
        v-if="pack"
        v-model="grammar"
        :pack="pack"
        :word="word"
        :evidence="word"
        :text="targetText"
      />
      <NoteDetails
        v-model:context="context"
        v-model:source="source"
        v-model:tags="tags"
      />

      <div class="form-actions">
        <FormHeaderActions
          :form="formId"
          :saving="busy"
          @cancel="emit('cancel')"
        />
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
