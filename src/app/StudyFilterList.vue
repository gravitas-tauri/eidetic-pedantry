<script setup lang="ts">
import ListRow from '../shared/ui/ListRow.vue'
import { same, type Selection } from '../core/selection/saved'

defineProps<{ saved: readonly (Selection & { detail: string, count: number })[], loading: boolean, filtersReady: boolean, resuming?: boolean, problem: boolean }>()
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
    class="rows saved-row"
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
      <ListRow
        cue="start"
        :title="item.name"
        :detail="item.detail"
        :disabled="!item.count || !filtersReady || loading || resuming || !!renaming"
        @click="emit('launch', { name: item.name, practice: item.practice })"
      />
      <details>
        <summary :aria-label="'Manage ' + item.name">
          …
        </summary>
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
      </details>
    </template>
  </div>
</template>

<style scoped>
.saved-row { display:flex; align-items:flex-start; }
.saved-row > :first-child { flex:1 1 12rem; overflow-wrap:anywhere; min-width:0; }
.saved-row button { text-align:left; overflow-wrap:anywhere; min-width:0; }
summary { display:grid; place-items:center; min-width:44px; min-height:52px; cursor:pointer; }
details[open] { max-width:45%; }
details button { width:100%; }
form { padding:var(--space-2); }
input { max-width:100%; }
</style>
