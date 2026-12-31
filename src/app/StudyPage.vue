<script setup lang="ts">
import { computed, inject, ref, watchEffect } from 'vue'
import { onBeforeRouteLeave, useRoute, useRouter } from 'vue-router'
import DueSummary from './DueSummary.vue'
import StartSession from './StartSession.vue'
import { pageHeaderKey } from '../shared/ui/pageHeader'

const route = useRoute()
const router = useRouter()
const dueSummary = ref<InstanceType<typeof DueSummary> | null>(null)
const session = ref<InstanceType<typeof StartSession>>()
const saving = computed(() => session.value?.saving || dueSummary.value?.saving)
onBeforeRouteLeave(() => !saving.value)
watchEffect(onCleanup => {
  if (!saving.value) return
  function warn(event: BeforeUnloadEvent) {
    event.preventDefault()
    event.returnValue = ''
  }
  window.addEventListener('beforeunload', warn)
  onCleanup(() => window.removeEventListener('beforeunload', warn))
})
// Counts stay out of the way during a session and its summary, and keep refreshing while hidden.
const pageHeader = inject(pageHeaderKey, null)
</script>

<template>
  <StartSession
    v-show="route.name !== 'study-suspended'"
    ref="session"
    :resuming="dueSummary?.saving"
    @reviewed="dueSummary?.refresh()"
    @add-note="router.push({ name: 'note-add' })"
  />
  <DueSummary
    v-show="(route.name === 'study' || route.name === 'study-suspended') && !pageHeader?.session && !pageHeader?.title"
    ref="dueSummary"
    :suspended-only="route.name === 'study-suspended'"
    @resumed="session?.refreshAfterResume()"
  />
</template>
