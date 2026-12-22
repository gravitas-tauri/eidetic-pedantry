<script setup lang="ts">
import { inject, ref } from 'vue'
import { useRouter } from 'vue-router'
import DueSummary from './DueSummary.vue'
import StartSession from './StartSession.vue'
import { pageHeaderKey } from './pageHeader'

const router = useRouter()
const dueSummary = ref<InstanceType<typeof DueSummary> | null>(null)
// Counts stay out of the way during a session and its summary, and keep refreshing while hidden.
const pageHeader = inject(pageHeaderKey, null)
</script>

<template>
  <DueSummary
    v-show="!pageHeader?.session && !pageHeader?.title"
    ref="dueSummary"
  />
  <StartSession
    @reviewed="dueSummary?.refresh()"
    @add-note="router.push({ name: 'note-add' })"
  />
  <RouterLink
    v-show="!pageHeader?.session && !pageHeader?.title"
    class="button"
    :to="{ name: 'stats' }"
  >
    View stats
  </RouterLink>
</template>
