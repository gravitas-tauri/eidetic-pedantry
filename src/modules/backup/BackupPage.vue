<script setup lang="ts">
import { nextTick, onMounted, onUnmounted, ref, shallowRef } from 'vue'
import { BackupCheckError, prepareBackup } from './index'
import type { BackupCodec, BackupServices } from './index'
import type { FileSink } from '../../core/ports/FileSink'
import { reportError } from '../../shared/reportError'

const props = defineProps<{ services: BackupServices; codec: BackupCodec; deliver: FileSink }>()
const backup = shallowRef<Awaited<ReturnType<typeof prepareBackup>>>(null)
const message = ref('Preparing backup…')
const busy = ref(false)
const retry = ref(false)
const button = ref<HTMLButtonElement>()
const status = ref<HTMLParagraphElement>()
const lifetime = new AbortController()

onUnmounted(() => {
  lifetime.abort()
  backup.value = null
})

function count(n: number, noun: string) {
  return `${n.toLocaleString('en-US')} ${noun}${n === 1 ? '' : 's'}`
}

async function prepare() {
  if (busy.value) return
  busy.value = true
  retry.value = false
  message.value = 'Preparing backup…'
  try {
    const result = await prepareBackup(props.services, props.codec, lifetime.signal)
    if (lifetime.signal.aborted) return
    backup.value = result
    message.value = result
      ? `Backup ready · ${count(result.notes, 'note')} · ${count(result.events, 'event')}`
      : 'Nothing to back up yet. Add a note first.'
  } catch (error) {
    if (lifetime.signal.aborted) return
    retry.value = true
    const failedCheck = error instanceof BackupCheckError
    reportError('Prepare backup', failedCheck ? 'Verification failed' : 'Read or encoding failed')
    message.value = failedCheck
      ? 'The backup could not be checked, so it was not saved. Please try again.'
      : 'Could not create the backup. Please try again.'
  } finally {
    busy.value = false
  }
}

async function act() {
  if (busy.value) return
  if (retry.value) {
    await prepare()
  } else if (backup.value) {
    busy.value = true
    message.value = 'Saving backup…'
    try {
      const result = await props.deliver(backup.value.file)
      if (lifetime.signal.aborted) return
      if (result === 'cancelled') {
        message.value = 'Sharing cancelled.'
      } else {
        backup.value = null
        message.value = 'Check that your backup is in Downloads or where you chose to save it.'
      }
    } catch {
      if (lifetime.signal.aborted) return
      reportError('Save backup', 'Delivery failed')
      message.value = 'Could not hand the backup to your device. Please try again.'
    } finally {
      busy.value = false
    }
  }
  await nextTick()
  const target = button.value?.disabled ? status.value : button.value
  target?.focus()
}

onMounted(prepare)
</script>

<template>
  <h2>Back up data</h2>
  <p
    ref="status"
    role="status"
    tabindex="-1"
  >
    {{ message }}
  </p>
  <p v-if="backup">
    Your backup includes deleted notes, review history and settings. It is not encrypted. Keep it private.
  </p>
  <button
    ref="button"
    type="button"
    :disabled="busy || (!backup && !retry)"
    @click="act"
  >
    {{ retry ? 'Try again' : 'Save backup' }}
  </button>
  <p><RouterLink :to="{ name: 'home' }">Home</RouterLink></p>
</template>

<style scoped>
button:disabled { background: #586661; cursor: default; }
</style>
