<script setup lang="ts">
import { ref } from 'vue'
import AppDialog from './AppDialog.vue'
import AppIcon from './AppIcon.vue'
import ListRow from './ListRow.vue'

defineProps<{ fromDeck?: string }>()
const open = ref(false)
</script>

<template>
  <button
    type="button"
    class="button-primary button-small"
    aria-haspopup="dialog"
    @click="open = true"
  >
    <AppIcon name="plus" />Add notes
  </button>
  <AppDialog
    title="Add notes"
    :open="open"
    @cancel="open = false"
  >
    <template v-if="open">
      <div class="rows">
        <ListRow
          title="Add a note"
          cue="page"
          :to="{ name: 'note-add', query: { fromDeck } }"
        />
        <ListRow
          title="Import notes"
          cue="page"
          :to="{ name: 'note-import', query: { fromDeck } }"
        />
      </div>
      <button
        type="button"
        @click="open = false"
      >
        Cancel
      </button>
    </template>
  </AppDialog>
</template>
