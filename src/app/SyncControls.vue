<script setup lang="ts">
import { computed, watch } from 'vue'
import { useRoute } from 'vue-router'
import { reportError } from '../shared/reportError'
import ListRow from '../shared/ui/ListRow.vue'
import type { SyncService } from './sync'
import SyncDialog from './SyncDialog.vue'
import { describeFailure, lastSynced } from './syncMessages'

/** The Sync row in Settings and the dialog it opens. */
const props = defineProps<{ sync: SyncService }>()
const emit = defineEmits<{ settled: [] }>()
const route = useRoute()
const detail = computed(() => {
  const { connection, joinNeeded, paused, question, outcome, lastConfirmedAt } = props.sync.state
  if (!connection) return 'Not connected'
  if (joinNeeded) return 'Choose whether to add existing history'
  if (paused) return 'Sync paused. Reconnect to continue.'
  if (question) return 'Your devices disagree. Choose what to keep.'
  // Before the first outcome there is nothing to report yet.
  return outcome && describeFailure(outcome) ? `The latest sync did not finish. ${lastSynced(lastConfirmedAt)}` : lastSynced(lastConfirmedAt)
})

// The choices have just been stored, so the rest of Settings is out of date.
watch(() => props.sync.state.question, (next, previous) => { if (!next && previous?.conflicts.length) emit('settled') })

// Access can expire while Settings stays open, so check again each time the dialog opens or closes.
watch(() => route.meta.dialog, async () => {
  try {
    await props.sync.refresh()
  } catch (cause) {
    // The row keeps showing the connection this window last saw.
    reportError('Read sync connection', cause)
  }
}, { immediate: true })
</script>

<template>
  <h2>Sync</h2>
  <div class="rows">
    <ListRow
      title="Sync"
      :detail="detail"
      data-dialog="sync"
      cue="dialog"
      @click="$router.push({ name: 'sync' })"
    />
  </div>
  <SyncDialog
    v-if="route.meta.dialog === 'sync'"
    :sync="sync"
  />
</template>
