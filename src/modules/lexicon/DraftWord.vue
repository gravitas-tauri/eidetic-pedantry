<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, shallowRef, watch } from 'vue'
import { languagePack, sameGrammar, targetContent, type NoteGrammar } from '../../core/grammar'
import { automaticMatch, contradictedHints } from '../../core/lexicon/decision'
import type { Lexicon } from '../../core/ports/Lexicon'
import type { ImportCheck } from '../capture'
import { reportError } from '../../shared/reportError'
import { describe } from './linking'
import WordChoices from './WordChoices.vue'

const props = defineProps<{ linked?: boolean, language: string, text: string, meaning: string, grammar?: NoteGrammar, lexicon: Lexicon }>()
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
const removed = computed(() => chosen.value
  ? [...contradictedHints(languagePack(props.language)!, content.value, chosen.value)] : [])
watch([input, () => props.language], () => {
  open.value = false
  result.value = selection.value = undefined
  status.value = ''
}, { flush: 'sync' })

watch([input, online, () => props.language], ([cleanedText, connected, language], _, cleanup) => {
  if (!cleanedText || !connected || result.value) return
  let active = true
  const timer = setTimeout(async () => {
    if (!navigator.onLine) return
    try {
      const response = await props.lexicon.candidates(language, cleanedText)
      if (!active) return
      if (response.kind !== 'ok') {
        status.value = 'Lookup unavailable. You can still save.'
        return
      }
      const candidates = response.value
      result.value = { cleanedText, version: response.version, candidates, candidateIds: candidates.map(item => item.id), link: false }
      const match = automaticMatch(languagePack(language)!, content.value.targetText, content.value.grammar, candidates)
      if (!props.linked && match.kind === 'single') choose(match.word.id)
      else selection.value = result.value
      status.value = match.kind === 'conflict' ? 'No match fits the grammar hints.' : candidates.length ? '' : 'No matching word.'
    } catch (cause) {
      if (!active) return
      reportError('Look up word', cause)
      status.value = 'Lookup unavailable. You can still save.'
    }
  }, 400)
  cleanup(() => { active = false; clearTimeout(timer) })
}, { immediate: true })

function choose(selectedId: string) {
  selection.value = { ...result.value!, selectedId, link: true }
  open.value = false
}
</script>

<template>
  <div
    v-if="result?.candidates.length"
    class="draft-link"
  >
    <span v-if="removed.length">Saving removes these hints: {{ removed.join(', ') }}.</span>
    <span v-if="chosen">{{ describe(chosen) }}</span>
    <button
      type="button"
      @click="open = true"
    >
      {{ chosen ? 'Change word' : 'Choose word (' + result.candidates.length + ')' }}
    </button>
    <button
      v-if="chosen"
      type="button"
      @click="selection = { ...result!, cleared: true }"
    >
      Clear choice
    </button>
    <WordChoices
      v-if="open"
      :title="text"
      :meaning="meaning"
      :choices="result.candidates"
      :current="selection?.selectedId"
      :pending="false"
      @link="choose"
      @cancel="open = false"
    />
  </div>
  <p
    v-if="status && !chosen"
    role="status"
    class="muted"
  >
    {{ status }}
  </p>
</template>

<style scoped>
.draft-link { display: flex; flex-wrap: wrap; align-items: center; gap: var(--space-2); overflow-wrap: anywhere; }
</style>
