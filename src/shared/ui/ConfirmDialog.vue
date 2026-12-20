<script setup lang="ts">
import { nextTick, onBeforeUnmount, ref, useId, watch } from 'vue'

/**
 * A modal confirmation. Focus starts on Cancel and returns to the opener on close.
 * Escape, Cancel and selecting outside the dialog all cancel, except while busy.
 */
const props = withDefaults(defineProps<{
  open: boolean
  title: string
  confirmLabel: string
  busyLabel?: string
  busy?: boolean
  confirmDisabled?: boolean
}>(), { busyLabel: 'Working…', busy: false, confirmDisabled: false })
const emit = defineEmits<{ confirm: [], cancel: [] }>()

const dialog = ref<HTMLDialogElement | null>(null)
const cancelButton = ref<HTMLButtonElement | null>(null)
const titleId = useId()
let opener: HTMLElement | null = null

function show(element: HTMLDialogElement) {
  // Every supported browser has showModal; the attribute keeps the dialog usable where it is missing.
  if (typeof element.showModal === 'function') element.showModal()
  else element.setAttribute('open', '')
}

function hide(element: HTMLDialogElement) {
  if (typeof element.close === 'function') element.close()
  else element.removeAttribute('open')
}

watch(() => props.open, async (open) => {
  if (open) {
    opener = document.activeElement instanceof HTMLElement ? document.activeElement : null
    await nextTick()
    if (!dialog.value || !props.open) return
    show(dialog.value)
    cancelButton.value?.focus()
  } else if (dialog.value) {
    // Close before the parent re-renders, so a parent that moves focus afterwards, such as to the next row, wins.
    hide(dialog.value)
    // A removed or disabled opener cannot take focus; the parent then chooses where focus goes.
    if (opener?.isConnected && !opener.matches(':disabled')) opener.focus()
    opener = null
  }
}, { immediate: true })

onBeforeUnmount(() => { if (dialog.value?.open) hide(dialog.value) })

function cancel() {
  if (props.open && !props.busy) emit('cancel')
}

function selectOutside(event: MouseEvent) {
  if (event.target === dialog.value) cancel()
}
</script>

<template>
  <dialog
    ref="dialog"
    class="confirm-dialog"
    :aria-labelledby="titleId"
    @cancel.prevent="cancel"
    @keydown.esc.prevent="cancel"
    @click="selectOutside"
  >
    <div class="confirm-dialog-body">
      <h2 :id="titleId">
        {{ title }}
      </h2>
      <slot />
      <div class="confirm-dialog-actions">
        <button
          ref="cancelButton"
          type="button"
          :disabled="busy"
          @click="cancel"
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
    </div>
  </dialog>
</template>

<style scoped>
.confirm-dialog {
  width: min(400px, calc(100% - 2 * var(--space-4)));
  padding: 0; border: 0; border-radius: var(--radius-lg);
  background: var(--color-surface); color: var(--color-ink);
}
.confirm-dialog::backdrop { background: rgb(23 43 37 / 0.45); }
.confirm-dialog-body { display: flex; flex-direction: column; gap: var(--space-3); padding: var(--space-5); }
.confirm-dialog-body h2 { font-size: var(--text-lg); }
.confirm-dialog-actions { display: grid; grid-template-columns: 1fr 1fr; gap: var(--space-3); }
.confirm-dialog-actions button { padding: 0 var(--space-3); }
</style>
