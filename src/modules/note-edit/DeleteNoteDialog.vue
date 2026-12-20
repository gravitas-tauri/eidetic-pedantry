<script setup lang="ts">
import { ref, watch } from 'vue'
import type { Deck } from '../../core/model'
import { StaleNoteError } from '../../core/storage'
import ConfirmDialog from '../../shared/ui/ConfirmDialog.vue'
import { reportError } from '../../shared/reportError'
import { deleteNote } from './index'
import type { NoteEditServices, NoteSnapshot } from './index'

/** Confirms and deletes one note against its baseline. The parent closes it by clearing `note`. */
const props = defineProps<{
  deck?: Deck
  note: NoteSnapshot | null
  cardCount: number
  services: NoteEditServices | null
  /** Set when deleting would also discard unsaved changes. */
  draftWarning?: boolean
}>()
const emit = defineEmits<{ deleted: [], cancel: [], conflict: [], deleting: [pending: boolean] }>()

const busy = ref(false)
const error = ref<string | null>(null)
const conflict = ref(false)

watch(() => props.note, () => {
  error.value = null
  conflict.value = false
})

async function confirm() {
  if (busy.value || conflict.value || !props.note || !props.services) return
  busy.value = true
  emit('deleting', true)
  error.value = null
  try {
    await deleteNote(props.note, props.services)
    emit('deleted')
  } catch (cause) {
    if (cause instanceof StaleNoteError) {
      conflict.value = true
      error.value = 'This note changed or was deleted elsewhere. Nothing was deleted.'
      emit('conflict')
    } else {
      reportError('Delete note', cause)
      error.value = 'Could not delete your note. Nothing was deleted. Please try again.'
    }
  } finally {
    busy.value = false
    emit('deleting', false)
  }
}
</script>

<template>
  <ConfirmDialog
    :open="!!note"
    title="Delete note?"
    confirm-label="Delete note"
    busy-label="Deleting…"
    :busy="busy"
    :confirm-disabled="conflict"
    @confirm="confirm"
    @cancel="emit('cancel')"
  >
    <div
      v-if="note"
      class="note"
    >
      <p
        class="target-text"
        :lang="deck?.targetLanguageCode"
      >
        {{ note.targetText }}
      </p>
      <p class="muted">
        <span :lang="deck?.baseLanguageCode">{{ note.meaning }}</span>
      </p>
    </div>
    <p class="warning">
      This deletes the note and its {{ cardCount === 1 ? '1 card' : `${cardCount} cards` }}. Review history is kept in the event log.<template v-if="draftWarning">
        Your unsaved changes will be lost.
      </template>
    </p>
    <p
      v-if="error"
      role="alert"
    >
      {{ error }}
    </p>
  </ConfirmDialog>
</template>

<style scoped>
.note { padding: var(--space-3) var(--space-4); border-radius: var(--radius-md); background: var(--color-surface-muted); }
.target-text { font-size: var(--text-lg); }
.warning, [role='alert'] {
  padding: var(--space-3); border-radius: var(--radius-md);
  background: var(--color-danger-soft); color: var(--color-danger); font-size: var(--text-sm);
}
[role='alert'] { font-weight: 600; }
</style>
