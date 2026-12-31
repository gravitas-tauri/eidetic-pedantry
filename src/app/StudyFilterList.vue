<script setup lang="ts">
import { same, type Selection } from '../core/selection/saved'

defineProps<{ saved: readonly Selection[], loading: boolean, filtersReady: boolean, resuming?: boolean, problem: boolean }>()
const renaming = defineModel<Selection>('renaming')
const newName = defineModel<string>('newName', { required: true })
const emit = defineEmits<{ launch: [item: Selection], modify: [item: Selection, duplicate: boolean], change: [item: Selection, action: 'rename' | 'delete'] }>()
</script>

<template>
  <p v-if="!saved.length">
    Save a filter before starting, while studying or after a session.
  </p>
  <div
    v-for="(item, i) in saved"
    :key="i"
    class="saved-row"
  >
    <form
      v-if="renaming && same(renaming.practice, item.practice)"
      @submit.prevent="emit('change', item, 'rename')"
    >
      <label>Filter name <input
        v-model="newName"
        :disabled="loading"
        required
      ></label>
      <button :disabled="loading || !newName.trim()">
        Save name
      </button>
      <button
        type="button"
        :disabled="loading"
        @click="renaming = undefined"
      >
        Cancel
      </button>
    </form>
    <template v-else>
      <button
        :disabled="!filtersReady || loading || resuming || !!renaming"
        @click="emit('launch', item)"
      >
        {{ item.name }}
      </button>
      <button
        :disabled="loading || !!problem || !!renaming"
        @click="renaming = item; newName = item.name"
      >
        Rename
      </button>
      <button
        :disabled="loading || !!problem || !!renaming"
        @click="emit('modify', item, false)"
      >
        Edit
      </button>
      <button
        :disabled="loading || !!problem || !!renaming"
        @click="emit('modify', item, true)"
      >
        Duplicate
      </button>
      <button
        :disabled="loading || !!problem || !!renaming"
        @click="emit('change', item, 'delete')"
      >
        Delete
      </button>
    </template>
  </div>
</template>

<style scoped>
.saved-row { display:flex; flex-wrap:wrap; gap:var(--space-2); }
.saved-row > :first-child { flex:1 1 12rem; overflow-wrap:anywhere; min-width:0; }
.saved-row button { text-align:left; overflow-wrap:anywhere; min-width:0; }
</style>
