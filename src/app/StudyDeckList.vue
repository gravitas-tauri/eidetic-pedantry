<script setup lang="ts">
defineProps<{ names: Record<string, string>, selected: readonly string[] }>()
const draft = defineModel<string[]>({ required: true })
</script>

<template>
  <label
    v-for="id in new Set([...Object.keys(names), ...selected])"
    :key="id"
  >
    {{ names[id] ?? id }}
    <input
      v-model="draft"
      type="checkbox"
      :value="id"
    >
  </label>
</template>

<style scoped>
label { display:flex; gap:8px; align-items:center; justify-content:space-between; min-height:44px; padding-block:8px; }
input { flex:none; width:22px; height:22px; min-height:0; }
</style>
