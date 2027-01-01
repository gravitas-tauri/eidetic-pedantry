<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref, shallowRef, watch } from 'vue'
import { generateInflectedForms, languagePack, sameGrammar, targetContent, type NoteGrammar } from '../../core/grammar'
import { automaticMatch, rerankCheck } from '../../core/lexicon/decision'
import type { Lexicon } from '../../core/ports/Lexicon'
import type { ImportCheck } from '../capture'
import { reportError } from '../../shared/reportError'
import InflectedFormsTable from './InflectedFormsTable.vue'
import { describe, stateLabel, type Word } from './linking'
import WordChoices from './WordChoices.vue'

const props = defineProps<{ word?: Word, editing?: boolean, changed?: boolean, language: string, text: string, grammar?: NoteGrammar, lexicon?: Lexicon }>()
const emit = defineEmits<{ remove: [grammar?: NoteGrammar], refresh: [] }>()
const cleared = defineModel<boolean>('cleared')
const viewing = ref(false)
const linked = computed(() => props.word?.decision?.type === 'noteLinked' ? props.word.decision.lexemeId : undefined)
const forms = computed(() => {
  const word = props.word
  if (word?.decision?.type !== 'noteLinked') return
  return generateInflectedForms({ language: word.language, lexemeId: word.decision.lexemeId,
    link: word.decision, saved: word.saved })
})
const selection = defineModel<ImportCheck>()
const result = shallowRef<ImportCheck>()
const open = ref(false)
const status = ref('')
const online = ref(navigator.onLine)
const update = () => { online.value = navigator.onLine }
onMounted(() => {
  window.addEventListener('online', update)
  window.addEventListener('offline', update)
})
onUnmounted(() => {
  window.removeEventListener('online', update)
  window.removeEventListener('offline', update)
})

const content = computed<ReturnType<typeof targetContent>>(previous => {
  const next = targetContent(props.language, props.text, props.grammar)
  return previous && previous.targetText === next.targetText && previous.error === next.error &&
    sameGrammar(previous.grammar, next.grammar) ? previous : next
})
const input = computed(() => {
  const pack = languagePack(props.language)
  if (!pack || !content.value.targetText) return undefined
  if (content.value.error) return
  const cleaned = pack.clean(content.value.targetText, content.value.grammar)
  if (cleaned.kind === 'word' && !pack.hasAlternatives(content.value.targetText)) return cleaned
  return undefined
})
const chosen = computed(() => selection.value?.candidates.find(item => item.id === selection.value?.selectedId))
// An update can remove the chosen word. Keep the choice unresolved until the person decides again.
const lost = computed(() => !!selection.value?.link && !chosen.value)
const current = computed(() => !cleared.value && !selection.value?.cleared && !chosen.value && !lost.value && linked.value)
const selected = computed(() => chosen.value ?? (current.value ? props.word?.linked : undefined))
const cached = computed(() => {
  const check = props.word?.check
  if (!check?.candidates || !input.value) return undefined
  const ranked = rerankCheck(languagePack(props.language)!, content.value, check)
  return JSON.stringify(ranked.cleanedText) === JSON.stringify(input.value) ? ranked : undefined
})

watch([content, () => props.language], () => {
  open.value = viewing.value = false
  result.value = selection.value = undefined
  cleared.value = false
  status.value = ''
}, { flush: 'sync' })

function show(check: ImportCheck) {
  result.value = check
  const match = automaticMatch(languagePack(props.language)!, content.value.targetText, content.value.grammar, check.candidates)
  if (!selection.value?.link && !selection.value?.cleared && !cleared.value && (!props.editing || props.changed)) {
    if (!linked.value && match.kind === 'single') choose(match.word.id)
    else selection.value = check
  }
  status.value = match.kind === 'conflict' ? 'No match fits the grammar hints.' : check.candidates.length ? '' : 'No matching word.'
}

watch([input, online, () => props.language, cached], ([cleanedText, , language, saved], _, cleanup) => {
  if (!cleanedText) return
  if (saved?.candidates) {
    show({ ...saved, candidates: saved.candidates, link: false })
    return
  }
  const lexicon = props.lexicon
  if (!lexicon || result.value) return
  let active = true
  const timer = setTimeout(async () => {
    try {
      const response = await lexicon.candidates(language, cleanedText)
      if (!active) return
      if (response.kind !== 'ok') {
        status.value = 'Lookup unavailable. You can still save.'
        return
      }
      const candidates = response.value
      show({ cleanedText, version: response.version, candidates, candidateIds: candidates.map(item => item.id), link: false })
    } catch (cause) {
      if (!active) return
      reportError('Look up word', cause)
      status.value = 'Lookup unavailable. You can still save.'
    }
  }, 400)
  cleanup(() => { active = false; clearTimeout(timer) })
}, { immediate: true })

function choose(selectedId: string) {
  cleared.value = viewing.value = false
  selection.value = selectedId === linked.value && !props.changed ? undefined : { ...result.value!, selectedId, link: true }
  open.value = false
}
const section = ref<HTMLElement>()
function focusChoice() {
  void nextTick(() => {
    const target = section.value?.querySelector<HTMLElement>('.list-row-choose, .form-actions button')
    const fallback = section.value?.querySelector<HTMLElement>('.hint button, h2[tabindex]')
    const next = target ?? fallback
    next?.focus()
  })
}

defineExpose({ focusChoice })

// Save can supply newer matches than the last lookup shown here.
watch(selection, next => {
  if (!next || !result.value || next.version <= result.value.version) return
  const { version, cleanedText, candidateIds, candidates } = next
  result.value = { version, cleanedText, candidateIds, candidates, link: false }
})

watch(result, async () => {
  const active = document.activeElement
  if (!active || !section.value?.contains(active)) return
  await nextTick()
  if (!active.isConnected && document.activeElement === document.body) focusChoice()
})

function toggleForms() {
  viewing.value = !viewing.value
  if (viewing.value) emit('refresh')
}

function clear() {
  open.value = viewing.value = false
  cleared.value = true
  focusChoice()
  selection.value = result.value ? { ...result.value, cleared: true } : undefined
}
</script>

<template>
  <section
    ref="section"
    class="grammar"
  >
    <h2 tabindex="-1">Grammar</h2>
    <WordChoices
      :language="language"
      :text="content.targetText"
      :grammar="content.grammar"
      :hints="grammar"
      :choices="open || (!current && !chosen) ? result?.candidates ?? [] : []"
      :selected="chosen"
      @remove="emit('remove', $event); focusChoice()"
      @choose="choose($event); focusChoice()"
    />
    <p v-if="lost">
      The word you chose is no longer in the dictionary. Choose another word or clear the choice.
    </p>
    <p v-else-if="current && word">
      {{ stateLabel(word) }}
    </p>
    <p v-else-if="selected">
      {{ describe(selected) }}
    </p>
    <p
      v-else-if="status"
      role="status"
      class="muted"
    >
      {{ status }}
    </p>
    <div
      v-if="current || chosen || lost"
      class="form-actions"
    >
      <button
        v-if="!lost && result?.candidates.length"
        type="button"
        :aria-expanded="open"
        @click="open = !open; focusChoice()"
      >
        {{ open ? 'Keep choice' : 'Change' }}
      </button>
      <button
        type="button"
        @click="clear"
      >
        Clear choice
      </button>
      <button
        v-if="current"
        type="button"
        :aria-expanded="viewing"
        @click="toggleForms"
      >
        {{ viewing ? 'Hide inflected forms' : 'View inflected forms' }}
      </button>
    </div>
    <div v-if="viewing && current && forms">
      <p v-if="forms.status === 'linked-word-unavailable'">
        The linked word is unavailable.
      </p>
      <p v-else-if="forms.status === 'unsupported' || !forms.results.length">
        No inflected forms are available for this word.
      </p>
      <InflectedFormsTable
        v-else-if="word?.saved"
        :word="word.saved.lexeme"
        :language="language"
        :results="forms.results"
      />
    </div>
  </section>
</template>

<style scoped>
.grammar { display: grid; min-width: 0; gap: var(--space-2); overflow-wrap: anywhere; }
</style>
