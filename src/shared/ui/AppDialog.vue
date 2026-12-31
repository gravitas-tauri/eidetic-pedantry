<script setup lang="ts">
import { nextTick, onBeforeUnmount, ref, useId, watch } from 'vue'

/**
 * A modal dialog. Focus starts on the control marked `data-initial-focus`, or the title, and returns
 * to the opener on close. Escape and selecting outside the dialog cancel, except while busy.
 */
const props = withDefaults(defineProps<{
  open: boolean
  title: string
  busy?: boolean
}>(), { busy: false })
const emit = defineEmits<{ cancel: [] }>()

const dialog = ref<HTMLDialogElement | null>(null)
const heading = ref<HTMLElement | null>(null)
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
    ;(dialog.value.querySelector<HTMLElement>('[data-initial-focus]') ?? heading.value)?.focus()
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
    class="app-dialog"
    :aria-labelledby="titleId"
    @cancel.prevent="cancel"
    @keydown.esc.prevent="cancel"
    @click="selectOutside"
  >
    <div class="app-dialog-body">
      <h2
        :id="titleId"
        ref="heading"
        tabindex="-1"
      >
        {{ title }}
      </h2>
      <slot />
    </div>
  </dialog>
</template>

<style scoped>
.app-dialog {
  width: min(400px, calc(100% - 2 * var(--space-4)));
  margin: auto; /* The page's vertical rhythm would otherwise pin it to the top. */
  padding: 0; border: 0; border-radius: var(--radius-lg);
  background: var(--color-surface); color: var(--color-ink);
}
.app-dialog::backdrop { background: rgb(23 43 37 / 0.45); }
.app-dialog-body { display: flex; flex-direction: column; gap: var(--space-3); padding: var(--space-5); overflow-wrap: anywhere; }
.app-dialog-body h2 { font-size: var(--text-lg); }
.app-dialog-body h2:focus { outline: none; }
</style>
