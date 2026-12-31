<script setup lang="ts">
defineProps<{ savedName?: string, saving: boolean, disabled: boolean }>()
defineEmits<{ save: [] }>()
</script>

<template>
  <div class="filter-save">
    <span
      v-if="savedName"
      role="status"
    >Saved · {{ savedName }}</span>
    <button
      v-else
      type="button"
      :disabled="saving || disabled"
      @click="$emit('save')"
    >
      Save filter
    </button>
    <span
      v-if="saving"
      role="status"
    >Saving filter…</span>
  </div>
</template>
