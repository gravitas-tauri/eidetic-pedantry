<script setup lang="ts">
import { watch } from 'vue'
import { grammarWarnings, languagePack } from '../../core/grammar'
import { useWords, type Linking } from './linking'

const props = defineProps<{ service: Linking, count: number }>()
const emit = defineEmits<{ conflicts: [ids: Set<string>] }>()
const { words, failed, load, suggestions, flagged, unchecked } = useWords(props.service)
watch([words, failed], () => {
  const ids = new Set<string>()
  if (!failed.value) {
    for (const { note, language, linked } of words.value) {
      if (linked && note.grammar && grammarWarnings(languagePack(language), note.targetText, note.grammar, linked).size) ids.add(note.id)
    }
  }
  emit('conflicts', ids)
})
watch(() => props.count, load, { immediate: true })
</script>

<template>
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
  <p v-else-if="suggestions.length || flagged.length || unchecked">
    <template v-if="suggestions.length">
      {{ suggestions.length }} {{ suggestions.length === 1 ? 'note' : 'notes' }} can be linked ·
      <RouterLink :to="{ name: 'link-words' }">Link words</RouterLink>
    </template>
    <RouterLink
      v-else-if="flagged.length"
      :to="{ name: 'link-words' }"
    >Check links</RouterLink>
    <span v-if="unchecked">
      {{ suggestions.length || flagged.length ? ' · ' : '' }}{{ unchecked }} not yet checked.
      {{ service.background.busy ? 'Checking…' : 'Connect to the internet to check them.' }}
      <button
        v-if="!service.background.busy"
        type="button"
        @click="service.background.check()"
      >Retry</button>
    </span>
  </p>
</template>
