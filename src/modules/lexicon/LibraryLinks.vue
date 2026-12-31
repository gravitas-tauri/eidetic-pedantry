<script setup lang="ts">
import ListRow from '../../shared/ui/ListRow.vue'
import { watch } from 'vue'
import { libraryDetails, useWords, type Linking } from './linking'

const props = defineProps<{ service: Linking, count: number, summaryOnly?: boolean }>()
const emit = defineEmits<{ conflicts: [ids: Set<string>], linked: [words: Map<string, { lemma: string, details: string }>] }>()
const { words, failed, load, review, unchecked } = useWords(props.service)
watch([words, failed], () => {
  const ids = new Set<string>()
  if (!failed.value) {
    for (const { note, warning } of words.value) {
      if (warning === 'conflict') ids.add(note.id)
    }
  }
  emit('conflicts', ids)
  emit('linked', new Map(failed.value ? [] : words.value.flatMap(({ note, linked }) => linked
    ? [[note.id, { lemma: linked.lemma, details: libraryDetails(linked) }] as const] : [])))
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
  <template v-else-if="!summaryOnly">
    <ListRow
      v-if="words.length"
      title="Review grammar"
      cue="page"
      :detail="String(review.length)"
      :to="{ name: 'link-words' }"
    />
    <p v-if="unchecked">
      {{ unchecked }} not yet checked.
      {{ service.background.busy ? 'Checking…' : 'Connect to the internet to check them.' }}
      <button
        v-if="!service.background.busy"
        type="button"
        @click="service.background.check()"
      >
        Retry
      </button>
    </p>
  </template>
</template>
