<script setup lang="ts">
import { computed } from 'vue'

const context = defineModel<string>('context', { required: true })
const source = defineModel<string>('source', { required: true })
const tags = defineModel<string>('tags')
const summary = computed(() => [
  context.value.trim() && 'Context',
  source.value.trim() && 'Source',
  tags.value?.trim() && 'Tags',
].filter(Boolean).join(' · '))
</script>

<template>
  <details>
    <summary>
      Context, source and tags
      <span
        v-if="summary"
        class="muted"
      >Entered: {{ summary }}</span>
    </summary>
    <label>Context (optional) <textarea v-model="context" /></label>
    <label>Source (optional) <input
      v-model="source"
      type="text"
    ></label>
    <label>Note tags (one per line, optional) <textarea v-model="tags" /></label>
  </details>
</template>

<style scoped>
details { min-width: 0; border-block: 1px solid var(--color-line); }
summary { cursor: pointer; padding-block: var(--space-3); font-weight: 600; }
summary span { display: block; font-weight: 400; }
details label { margin: 0 0 var(--space-3); }
</style>
