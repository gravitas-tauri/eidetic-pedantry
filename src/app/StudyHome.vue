<script setup lang="ts">
import type { Selection } from '../core/selection/saved'
import ListRow from '../shared/ui/ListRow.vue'

defineProps<{ last?: Selection, detail?: string, disabled: boolean }>()
const emit = defineEmits<{ launch: [item: Selection] }>()
</script>

<template>
  <button
    v-if="last"
    class="button-primary repeat-selection"
    :disabled="disabled"
    @click="emit('launch', last)"
  >
    Repeat previous
    <small>{{ last.name }}</small>
    <small>{{ detail }}</small>
  </button>
  <div class="rows">
    <ListRow
      title="Select a deck"
      cue="page"
      to="/study/decks"
    />
    <ListRow
      title="Select a saved filter"
      cue="page"
      to="/study/filters"
    />
    <ListRow
      title="New learning objective"
      cue="page"
      to="/study/objective"
    />
    <ListRow
      title="Stats"
      cue="page"
      to="/study/stats"
    />
    <ListRow
      title="Suspended cards"
      cue="page"
      to="/study/suspended"
    />
  </div>
</template>

<style scoped>
.repeat-selection { flex-direction:column; padding:var(--space-3); overflow-wrap:anywhere; min-width:0; }
small { display:block; font-weight:400; max-width:100%; }
</style>
