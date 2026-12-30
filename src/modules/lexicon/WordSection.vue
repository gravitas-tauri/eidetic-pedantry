<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import { generateInflectedForms, sameGrammar } from '../../core/grammar'
import type { Lexeme } from '../../core/lexicon'
import { languageName, type Note } from '../../core/model'
import { describe, stateLabel, useWords, type Linking } from './linking'
import InflectedFormsTable from './InflectedFormsTable.vue'
import WordChoices from './WordChoices.vue'

const props = defineProps<{ service: Linking, note: Pick<Note, 'id' | 'targetText' | 'grammar'>, hideControls: boolean }>()
const emit = defineEmits<{ decision: [id: string, linked: boolean, note: Note], saving: [value: boolean], linkedWord: [source?: Lexeme, linked?: Lexeme] }>()
const { words, load, save, pending, failed, error } = useWords(props.service)
const word = computed(() => words.value.find(item => item.note.id === props.note.id && item.note.targetText === props.note.targetText))
const controlsReady = computed(() => !props.hideControls && sameGrammar(word.value?.note.grammar, props.note.grammar))
const decision = computed(() => word.value?.decision)
const linked = computed(() => decision.value?.type === 'noteLinked' ? decision.value.lexemeId : undefined)
const matches = computed(() => word.value?.check?.candidates ?? [])
const editing = ref(false)
const notice = ref('')
const heading = ref<HTMLElement>()
const choices = ref<InstanceType<typeof WordChoices>>()
const change = ref<HTMLButtonElement>()
const removed = computed(() => word.value?.warning === 'removed' && matches.value.length > 0)
const viewing = ref(false)
const opening = ref(false)
const forms = computed(() => {
  const current = word.value
  if (!current || current.decision?.type !== 'noteLinked') return
  return generateInflectedForms({ language: current.language, lexemeId: current.decision.lexemeId,
    link: current.decision, saved: current.saved })
})

const grammarSource = computed(() => failed.value ? undefined : word.value?.grammarSource)
watch([grammarSource, word, failed], () => emit('linkedWord', grammarSource.value, failed.value ? undefined : word.value?.linked), { immediate: true })

watch(linked, () => { viewing.value = false })

watch(() => props.hideControls, hidden => {
  if (hidden) editing.value = viewing.value = false
})

watch(() => props.note, () => {
  editing.value = false
  notice.value = error.value = ''
  void load()
}, { immediate: true })

async function toggle(open: boolean) {
  viewing.value = false
  editing.value = open
  error.value = notice.value = ''
  await nextTick()
  if (open) choices.value?.focus()
  else change.value?.focus()
}

async function toggleForms() {
  if (opening.value) return
  if (viewing.value) {
    viewing.value = false
    return
  }
  const requestedLink = decision.value?.id
  opening.value = true
  try {
    await load()
    if (!failed.value && linked.value && !editing.value && decision.value?.id === requestedLink) viewing.value = true
  } finally {
    opening.value = false
  }
}

async function decide(action: 'link' | 'unlink', id?: string) {
  if (!word.value || pending.value) return
  if (id && linked.value === id) return toggle(false)
  notice.value = ''
  emit('saving', true)
  const result = await save(word.value, action, id)
  emit('saving', false)
  if (result) {
    editing.value = false
    if (result !== 'conflict') {
      emit('decision', result.event.id, result.event.type === 'noteLinked', result.note)
      notice.value = action === 'unlink' ? 'Unlinked.' : 'Linked.'
      await load()
    }
  }
  await nextTick()
  if (!result && choices.value) choices.value.focus()
  else heading.value?.focus()
}
</script>

<template>
  <section
    v-if="failed || error || (controlsReady && word && (!word.available || word.check))"
    class="panel saved-word"
  >
    <h2
      ref="heading"
      tabindex="-1"
    >
      Lexeme link
    </h2>
    <p
      v-if="failed"
      role="alert"
    >
      Could not load links. <button
        type="button"
        @click="load"
      >
        Retry
      </button>
    </p>
    <p
      v-if="error"
      role="alert"
    >
      {{ error }}
    </p>
    <p
      role="status"
      tabindex="-1"
    >
      {{ notice }}
    </p>
    <template v-if="controlsReady && word && !failed">
      <component
        :is="linked ? 'details' : 'div'"
        :open="word.warning ? true : undefined"
      >
        <summary v-if="linked">
          {{ stateLabel(word) }}
        </summary>
        <p v-else-if="!word.available">
          {{ stateLabel(word) }}
        </p>
        <p v-if="removed">
          The lexicon now has {{ describe(matches[0]!) }}.
        </p>
        <template v-if="linked && !editing">
          <button
            type="button"
            :aria-expanded="viewing"
            :disabled="pending"
            :aria-busy="opening"
            @click="toggleForms"
          >
            {{ viewing ? 'Hide inflected forms' : 'View inflected forms' }}
          </button>
          <div v-if="viewing && forms">
            <p v-if="forms.status === 'linked-word-unavailable'">
              The linked word is unavailable.
            </p>
            <p v-else-if="forms.status === 'unsupported' || !forms.results.length">
              No inflected forms are available for this word.
            </p>
            <InflectedFormsTable
              v-else-if="word.saved"
              :word="word.saved.lexeme"
              :language="word.language"
              :results="forms.results"
            />
          </div>
        </template>
        <WordChoices
          v-if="matches.length && editing"
          ref="choices"
          :title="note.targetText"
          :meaning="word.note.meaning"
          :language="word.language"
          :grammar="word.note.grammar"
          :choices="matches"
          :current="linked"
          :pending="pending"
          @cancel="toggle(false)"
          @link="decide('link', $event)"
        >
          <template #header>
            <p
              v-if="error"
              role="alert"
            >
              {{ error }}
            </p>
          </template>
          <button
            v-if="editing"
            type="button"
            @click="toggle(false)"
          >
            Cancel change
          </button>
        </WordChoices>
        <template v-else>
          <p v-if="word.check && !word.check.candidateIds.length">
            No match in the {{ languageName(word.language) }} lexicon {{ word.check.version }}
          </p>
          <div
            v-if="!word.available || matches.length"
            class="form-actions"
          >
            <button
              ref="change"
              type="button"
              :disabled="pending || !matches.length"
              @click="toggle(true)"
            >
              {{ linked ? (removed ? 'Change link' : 'Change') : 'Find a word' }}
            </button>
            <button
              v-if="linked"
              type="button"
              :disabled="pending"
              @click="decide('unlink')"
            >
              Unlink
            </button>
          </div>
        </template>
      </component>
    </template>
  </section>
</template>

<style scoped>
.saved-word { padding: var(--space-3); }
.saved-word > :empty { display: none; }
.saved-word details { margin: 0; }
summary { padding-block: var(--space-1); cursor: pointer; overflow-wrap: anywhere; }
.form-actions { margin-top: var(--space-2); }
</style>
