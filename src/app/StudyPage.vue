<script setup lang="ts">
import { computed, inject, ref, watchEffect } from 'vue'
import { onBeforeRouteLeave, useRouter } from 'vue-router'
import ListRow from '../shared/ui/ListRow.vue'
import DueSummary from './DueSummary.vue'
import StartSession from './StartSession.vue'
import { pageHeaderKey } from '../shared/ui/pageHeader'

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
    ref="session"
    :resuming="dueSummary?.saving"
    @reviewed="dueSummary?.refresh()"
    @add-note="router.push({ name: 'note-add' })"
  />
  <DueSummary
    v-show="!pageHeader?.session && !pageHeader?.title"
    ref="dueSummary"
    @resumed="session?.refreshAfterResume()"
  />
  <div
    v-show="!pageHeader?.session && !pageHeader?.title"
    class="rows"
  >
    <ListRow
      title="View stats"
      cue="page"
      :to="{ name: 'stats' }"
    />
  </div>
</template>
