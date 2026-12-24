<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import { formKey, type InflectedFormResult } from '../../core/grammar'
import { canGenerate } from '../../core/storage/formCards'
import { reportError } from '../../shared/reportError'
import type { Linking, Word } from './linking'
import InflectedFormsTable from './InflectedFormsTable.vue'

const props = defineProps<{
  word: Word
  service: Linking
  results: InflectedFormResult[]
  reload: (confirmation: string) => Promise<void>
}>()
const emit = defineEmits<{ saving: [value: boolean], generated: [count: number] }>()
const selected = ref<string[]>([])
const saving = ref(false)
const stale = ref(false)
const message = ref('')
const feedback = ref<HTMLElement>()
const existing = computed(() => new Map(props.word.choices.map(choice => [choice.key, choice])))
const allowed = computed(() => props.word.linked && canGenerate(props.word.language, props.word.note, props.word.linked))
const tableKeys = computed(() => {
  const keys = new Set<string>()
  for (const result of props.results) {
    if (result.status !== 'available') continue
    const key = formKey(result)
    const saved = existing.value.get(key)?.question
    if (!saved) {
      if (allowed.value) keys.add(key)
      continue
    }
    const sameAnswers = saved.answers.length === result.answers.length &&
      saved.answers.every((answer, index) => answer === result.answers[index])
    if (saved.prompt === result.prompt && sameAnswers) keys.add(key)
  }
  return keys
})
const previous = computed(() => props.word.choices.filter(item => !tableKeys.value.has(item.key)))
const selectable = computed(() => new Set([...tableKeys.value, ...existing.value.keys()]))
const changes = computed(() => {
  const keys = new Set(selected.value)
  return [...selectable.value].flatMap(key => {
    const requested = keys.has(key)
    const saved = existing.value.get(key)
    return (saved?.requested ?? false) === requested ? [] : [{ key, requested, create: !saved }]
  })
})
const newCount = computed(() => changes.value.filter(change => change.create).length)

const conflict = 'The note, word or choices changed. Nothing saved. Close and reopen the forms to refresh.'
let initial = new Set<string>()

// Preserve the draft across background checks that return the same word.
watch(() => JSON.stringify([props.word.note, props.word.decision, props.word.saved, props.word.choices]), (_, before) => {
  const dirty = selected.value.length !== initial.size || selected.value.some(key => !initial.has(key))
  if (before && !saving.value && (dirty || stale.value)) {
    stale.value = true
    message.value = conflict
    return
  }
  selected.value = props.word.choices.filter(item => item.requested).map(item => item.key)
  initial = new Set(selected.value)
  stale.value = false
  message.value = ''
}, { immediate: true })

async function save() {
  const { note, decision, saved, choices } = props.word
  if (saving.value || stale.value || !changes.value.length || decision?.type !== 'noteLinked') return
  const created = newCount.value
  saving.value = true
  emit('saving', true)
  message.value = 'Saving card choices…'
  try {
    const { ids, clock, store } = props.service
    const written = await store.writeFormChoices({
      note, linkId: decision.id, lexemeId: decision.lexemeId, saved, now: clock.now(), expected: choices,
      changes: changes.value.map(({ key, requested, create }) => ({
        key, requested, eventId: ids.generate(), ...(create && { cardId: ids.generate() }),
      })),
    })
    if (!written) {
      stale.value = true
      message.value = conflict
    } else {
      emit('generated', created)
      message.value = ''
      await props.reload(created ? `Generated ${created} ${created === 1 ? 'card' : 'cards'}.` : 'Card choices saved.')
    }
  } catch (cause) {
    reportError('Save generated card choices', cause)
    message.value = 'Could not save card choices. Nothing saved. Try again.'
  } finally {
    saving.value = false
    if (message.value) {
      emit('saving', false)
      await nextTick()
      feedback.value?.focus()
    }
  }
}
</script>

<template>
  <p v-if="!allowed">
    Check the target text, grammar and link before generating new cards.
  </p>
  <InflectedFormsTable
    v-if="word.linked && results.length"
    v-model="selected"
    :language="word.language"
    :word="word.linked"
    :results="results"
    :selectable="tableKeys"
  />
  <fieldset v-if="previous.length">
    <legend>Saved questions</legend>
    <p>The current forms are unavailable or have changed. These cards keep their saved answers.</p>
    <label
      v-for="choice in previous"
      :key="choice.id"
      class="check-choice"
    >
      <input
        v-model="selected"
        type="checkbox"
        :value="choice.key"
      >
      {{ choice.question.prompt }} · {{ choice.question.answers.join(', ') }}
    </label>
  </fieldset>
  <template v-if="selectable.size">
    <p aria-live="polite">
      {{ selected.length }} selected · {{ newCount }} new
    </p>
    <p class="muted">
      Card choices save separately from the note. Clearing a choice keeps its review history. Study uses the card types enabled in Data → Settings.
    </p>
    <button
      type="button"
      :disabled="saving || stale || !changes.length"
      @click="save"
    >
      {{ existing.size ? 'Save card choices' : 'Generate cards' }}
    </button>
    <p
      ref="feedback"
      role="status"
      tabindex="-1"
    >
      {{ message }}
    </p>
  </template>
</template>
