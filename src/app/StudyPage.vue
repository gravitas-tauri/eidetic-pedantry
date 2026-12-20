<script setup lang="ts">
import { ref } from 'vue'
import { useRouter } from 'vue-router'
import DueSummary from './DueSummary.vue'
import StartSession from './StartSession.vue'

const router = useRouter()
const dueSummary = ref<InstanceType<typeof DueSummary> | null>(null)
</script>

<template>
  <DueSummary ref="dueSummary" />
  <StartSession
    @reviewed="dueSummary?.refresh()"
    @add-note="router.push({ name: 'note-add' })"
  />
</template>
