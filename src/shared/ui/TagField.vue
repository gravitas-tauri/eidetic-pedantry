<script setup lang="ts">
import { nextTick, ref, useId, watch } from 'vue'

defineProps<{ label: string, name: string }>()
// Existing tags are newline-delimited. Only new input treats commas as separators.
const model = defineModel<string>({ default: '' })
const id = useId()
const field = ref<HTMLInputElement>()
const tags = ref<string[]>([])
const pending = ref('')

function values(parts: string[]) {
  return [...new Set(parts.map(part => part.trim()).filter(Boolean))]
}

function draft() {
  return values([...tags.value, pending.value]).join('\n')
}

watch(model, text => {
  if (text === draft()) return
  tags.value = values(text.split('\n'))
  pending.value = ''
}, { immediate: true })

function enter(text: string, finish = false) {
  const parts = text.split(/[,\r\n]/)
  pending.value = finish ? '' : parts.pop() ?? ''
  tags.value = values([...tags.value, ...parts])
  model.value = draft()
}

function update(event: Event) {
  const input = event.target as HTMLInputElement
  enter(input.value)
  if (input.value !== pending.value) input.value = pending.value
}

function keydown(event: KeyboardEvent) {
  if (event.isComposing) return
  event.preventDefault()
  enter(pending.value, true)
}

function paste(event: ClipboardEvent) {
  const input = field.value!
  const text = event.clipboardData?.getData('text')
  if (!text || !/[,\r\n]/.test(text)) return
  event.preventDefault()
  enter(input.value.slice(0, input.selectionStart ?? 0) + text + input.value.slice(input.selectionEnd ?? input.value.length), true)
}

function remove(index: number) {
  tags.value.splice(index, 1)
  model.value = draft()
  void nextTick(() => field.value?.focus())
}
</script>

<template>
  <label :for="id">{{ label }}</label>
  <div class="tags">
    <button
      v-for="(tag, index) in tags"
      :key="tag"
      type="button"
      :aria-label="'Remove ' + tag"
      @click="remove(index)"
    >
      {{ tag }} ×
    </button>
    <input
      :id="id"
      ref="field"
      type="text"
      :name="name"
      :value="pending"
      placeholder="Separate tags with commas or Enter"
      @input="update"
      @paste="paste"
      @keydown.enter="keydown"
    >
  </div>
</template>

<style scoped>
.tags { display: flex; flex-wrap: wrap; gap: var(--space-2); border: 1px solid var(--color-line); border-radius: var(--radius-md); padding: var(--space-2); }
.tags button { border-radius: 2rem; max-width: 100%; overflow-wrap: anywhere; white-space: normal; }
.tags input { flex: 1 1 14rem; min-width: 0; border: 0; }
</style>
