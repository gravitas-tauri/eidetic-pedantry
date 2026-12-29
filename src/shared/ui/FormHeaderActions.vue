<script setup lang="ts">
import { inject, onBeforeUnmount, onMounted } from 'vue'
import AppIcon from './AppIcon.vue'
import { headerActionTarget, headerStartTarget, pageHeaderKey } from './pageHeader'

/**
 * Cancel and Save for a form, shown either side of the page title.
 * Without a page header, as in component tests, they render in place.
 */
defineProps<{
  /** The id of the form Save submits. */
  form: string
  /** A save is running. The controls keep focus, so the form must ignore repeated submissions. */
  saving?: boolean
  /** Other work is running and nothing can be saved or left. */
  busy?: boolean
  /** Saving is not possible, for example after a conflict. */
  saveDisabled?: boolean
}>()
const emit = defineEmits<{ cancel: [] }>()

const header = inject(pageHeaderKey, null)
onMounted(() => { if (header) header.form = true })
onBeforeUnmount(() => { if (header) header.form = false })
</script>

<template>
  <Teleport
    defer
    :to="headerStartTarget"
    :disabled="!header"
  >
    <button
      type="button"
      :class="{ 'header-icon-button': header }"
      :title="header ? 'Cancel' : undefined"
      :aria-disabled="saving || busy || undefined"
      @click="saving || busy || emit('cancel')"
    >
      <AppIcon
        v-if="header"
        name="clear"
      /><span :class="{ 'visually-hidden': header }">Cancel</span>
    </button>
  </Teleport>
  <Teleport
    defer
    :to="headerActionTarget"
    :disabled="!header"
  >
    <button
      type="submit"
      class="button-primary"
      :class="{ 'header-icon-button': header }"
      :form="form"
      :title="header ? 'Save' : undefined"
      :disabled="saveDisabled"
      :aria-disabled="saving || busy || undefined"
    >
      <AppIcon
        v-if="header"
        name="check"
      /><span :class="{ 'visually-hidden': header }">{{ saving ? 'Saving…' : 'Save' }}</span>
    </button>
  </Teleport>
</template>

<style scoped>
.header-icon-button { width: 44px; min-height: 44px; padding: 0; border-radius: 50%; }
</style>
