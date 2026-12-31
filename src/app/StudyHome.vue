<script setup lang="ts">
import type { Selection } from '../core/selection/saved'

defineProps<{ last?: Selection, loading: boolean, savingSelection: boolean, filtersReady: boolean, resuming?: boolean }>()
const emit = defineEmits<{ launch: [item: Selection], configure: [review: boolean], saved: [] }>()
</script>

<template>
  <h2>Start session</h2>
  <button
    v-if="last"
    class="button-primary repeat-selection"
    :disabled="!filtersReady || loading || savingSelection || resuming"
    @click="emit('launch', last)"
  >
    <span>Repeat last selection</span>
    <small>{{ last.name }}</small>
  </button>
  <button
    class="button-primary"
    :disabled="loading || savingSelection"
    @click="emit('configure', true)"
  >
    Review decks
  </button>
  <button
    class="button-primary"
    :disabled="loading || savingSelection"
    @click="emit('saved')"
  >
    Saved filters
  </button>
  <button
    class="button-primary"
    :disabled="loading || savingSelection"
    @click="emit('configure', false)"
  >
    New learning objective
  </button>
</template>

<style scoped>
.routes h2 { margin:0; }
@media (min-width: 768px) {
  .routes > button { min-height: 52px; }
  .routes .repeat-selection { padding-block: var(--space-2); }
}
@media (width < 768px) {
  .routes .repeat-selection { padding-block: var(--space-1); }
}
.routes button { text-align:left; overflow-wrap:anywhere; min-width:0; }
.routes small,.filter-save small { display:block; font-weight:400; }
.routes .repeat-selection { flex-direction:column; align-items:center; text-align:center; gap:0; }
.repeat-selection span { white-space:nowrap; }
.repeat-selection small { max-width:100%; }
</style>
