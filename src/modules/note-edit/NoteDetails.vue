<script setup lang="ts">
import TagField from '../../shared/ui/TagField.vue'

const context = defineModel<string>('context', { required: true })
const source = defineModel<string>('source', { required: true })
const tags = defineModel<string>('tags')
</script>

<template>
  <label>Context (optional) <textarea v-model="context" /></label>
  <label>Source (optional) <input
    v-model="source"
    type="text"
  ></label>
  <TagField
    v-model="tags"
    label="Note tags (optional)"
    name="note-tags"
  />
</template>
