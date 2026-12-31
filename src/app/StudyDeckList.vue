<script setup lang="ts">
import { computed, ref } from 'vue'

const props = defineProps<{ choices: { id: string, name: string, detail: string }[], selected: readonly string[] }>()
const search = ref('')
const visible = computed(() => {
  const missing = props.selected.filter(id => !props.choices.some(deck => deck.id === id))
  return [...props.choices, ...missing.map(id => ({ id, name: id, detail: 'Unavailable' }))]
    .filter(deck => deck.name.toLowerCase().includes(search.value.trim().toLowerCase()))
})
const draft = defineModel<string[]>({ required: true })
</script>

<template>
  <input
    v-model="search"
    type="search"
    placeholder="Search decks"
    aria-label="Search decks"
  >
  <p v-if="choices.length && !visible.length">
    No matching decks.
  </p>
  <label
    v-for="deck in visible"
    :key="deck.id"
  >
    <span>{{ deck.name }} <small>{{ deck.detail }}</small></span>
    <input
      v-model="draft"
      type="checkbox"
      :value="deck.id"
    >
  </label>
</template>

<style scoped>
label { display:flex; gap:8px; align-items:center; justify-content:space-between; min-height:44px; padding-block:8px; }
small { display:block; }
input[type=search] { width:100%; }
input[type=checkbox] { flex:none; width:22px; height:22px; min-height:0; }
</style>
