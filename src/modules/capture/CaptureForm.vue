<script setup lang="ts">
import { computed, nextTick, ref, shallowRef, useId, watch } from 'vue'
import { languages, languageName, validPair, type LanguagePair } from '../../core/model'
import { parseNoteTags } from '../../core/model/noteTags'
import FormHeaderActions from '../../shared/ui/FormHeaderActions.vue'
import LanguageChoices from '../../shared/LanguageChoices.vue'
import { languagePack, targetContent, type NoteGrammar } from '../../core/grammar'
import type { Lexicon } from '../../core/ports/Lexicon'
import { GrammarSection } from '../lexicon'
import { NoteDetails } from '../note-edit'
import type { ImportCheck, CaptureInput } from './index'

const props = defineProps<{
  pair: LanguagePair | null
  busy: boolean
  error: string | null
  lexicon?: Lexicon
}>()

const emit = defineEmits<{ submit: [payload: CaptureInput, deckName: string], cancel: [] }>()
const formId = useId()
const choices = ref({ targetLanguageCode: '', baseLanguageCode: '' })
const selected = computed(() => props.pair ?? choices.value)
const deckName = ref('')
const nameInput = ref<HTMLInputElement>()
const target = ref<HTMLTextAreaElement>()
const targetText = ref('')
const meaning = ref('')
const context = ref('')
const source = ref('')
const tags = ref('')
const grammar = shallowRef<NoteGrammar>()
const check = shallowRef<ImportCheck>()
const pack = computed(() => languagePack(selected.value.targetLanguageCode))
const validationAttempted = ref(false)
const hintError = computed(() => targetContent(selected.value.targetLanguageCode, targetText.value, grammar.value).error)
const nameInvalid = computed(() => validationAttempted.value && !props.pair && !deckName.value.trim())
const targetInvalid = computed(() => validationAttempted.value && (!targetText.value.trim() || hintError.value))
const meaningInvalid = computed(() => validationAttempted.value && !meaning.value.trim())
const dirty = computed(() => Boolean(targetText.value || meaning.value || context.value || source.value || tags.value ||
  (!props.pair && (deckName.value || choices.value.targetLanguageCode || choices.value.baseLanguageCode)) ||
  grammar.value || check.value))

watch(() => selected.value.targetLanguageCode, () => {
  grammar.value = undefined
  check.value = undefined
})

watch(() => props.busy, busy => {
  if (!busy && props.error) void nextTick(() => target.value?.focus())
})

defineExpose({ dirty })

function submit(event: Event) {
  const form = event.currentTarget as HTMLFormElement
  if (props.busy) return
  validationAttempted.value = true
  const { targetLanguageCode, baseLanguageCode } = selected.value
  if (nameInvalid.value) {
    nameInput.value?.focus()
    return
  }
  if (!validPair(selected.value)) {
    form.querySelectorAll('select')[targetLanguageCode ? 1 : 0]?.focus()
    return
  }
  if (targetInvalid.value || !meaning.value.trim()) {
    form.querySelectorAll('textarea')[targetInvalid.value ? 0 : 1]?.focus()
    return
  }
  emit('submit', { targetText: targetText.value, meaning: meaning.value, targetLanguageCode, baseLanguageCode, context: context.value, source: source.value, ...(tags.value && { tags: parseNoteTags(tags.value) }), cardTypes: ['recognition', 'production'], ...(grammar.value && { grammar: grammar.value }), ...(check.value && { check: check.value }) }, deckName.value)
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
        <p>Name your first deck and choose two different languages. The languages stay fixed after the first save.</p>
        <label>Deck name <input
          ref="nameInput"
          v-model="deckName"
          required
          :aria-invalid="nameInvalid ? 'true' : undefined"
          :aria-describedby="nameInvalid ? 'deckName-error' : undefined"
        ></label>
        <p
          v-if="nameInvalid"
          id="deckName-error"
          role="alert"
          class="field-error"
        >
          Enter a deck name.
        </p>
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
        {{ hintError || 'Enter target text.' }}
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
      <GrammarSection
        v-if="pack"
        v-model="check"
        :language="pack.code"
        :text="targetText"
        :grammar="grammar"
        :lexicon="lexicon"
        @remove="grammar = $event"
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
      v-if="busy"
      role="status"
    >
      Saving…
    </p>
  </form>
</template>

<style scoped>
form > * + * { margin-top: var(--space-3); }
</style>
