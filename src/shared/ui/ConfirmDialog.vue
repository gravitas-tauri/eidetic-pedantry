<script setup lang="ts">
import AppDialog from './AppDialog.vue'

/** Confirms a destructive action. Focus starts on Cancel. */
withDefaults(defineProps<{
  open: boolean
  title: string
  confirmLabel: string
  busyLabel?: string
  busy?: boolean
  confirmDisabled?: boolean
}>(), { busyLabel: 'Working…', busy: false, confirmDisabled: false })
const emit = defineEmits<{ confirm: [], cancel: [] }>()
</script>

<template>
  <AppDialog
    :open="open"
    :title="title"
    :busy="busy"
    @cancel="emit('cancel')"
  >
    <slot />
    <div class="confirm-dialog-actions">
      <button
        type="button"
        data-initial-focus
        :disabled="busy"
        @click="emit('cancel')"
      >
        Cancel
      </button>
      <button
        type="button"
        class="button-danger"
        :disabled="busy || confirmDisabled"
        @click="emit('confirm')"
      >
        {{ busy ? busyLabel : confirmLabel }}
      </button>
    </div>
  </AppDialog>
</template>

<style scoped>
.confirm-dialog-actions { display: grid; grid-template-columns: 1fr 1fr; gap: var(--space-3); }
.confirm-dialog-actions button { padding: 0 var(--space-3); }
</style>
