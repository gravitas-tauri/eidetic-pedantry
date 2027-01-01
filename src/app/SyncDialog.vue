<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue'
import type { MergeChoices } from '../core/sync'
import type { AuthoriseResult } from '../core/sync/access'
import { reportError } from '../shared/reportError'
import AppDialog from '../shared/ui/AppDialog.vue'
import type { SyncService } from './sync'
import SyncConflicts from './SyncConflicts.vue'
import { describeFailure, lastSynced, offlineMessage } from './syncMessages'
import { useCloseSettingsDialog } from './useCloseSettingsDialog'

const props = defineProps<{ sync: SyncService }>()
const close = useCloseSettingsDialog()
const google = ref<'idle' | 'loading' | 'ready'>('idle')
const waiting = ref(false)
const answering = ref(false)
const chooseAnother = ref(false)
const saving = ref(false)
/** What the person was deciding changed before their answer was stored. */
const changed = ref(false)
/** The last request here could not start because the device was offline. */
const offline = ref(false)
/** What went wrong with the last action here. */
const problem = ref('')
const message = ref<HTMLElement>()
let left = false

const view = computed(() => {
  const { connection, joinNeeded, paused, question } = props.sync.state
  if (!connection) return 'connect'
  if (joinNeeded) return 'join'
  if (paused) return 'paused'
  return question ? 'conflicts' : 'connected'
})
const connectLabel = computed(() => {
  if (google.value === 'loading') return 'Loading Google…'
  if (view.value === 'connect') return google.value === 'ready' ? 'Choose Google account' : 'Continue'
  if (google.value === 'idle') return 'Try again'
  return chooseAnother.value ? 'Choose another account' : 'Reconnect'
})
const progress = computed(() => {
  if (waiting.value) return 'Waiting for Google…'
  const { exchanging, outcome, lastConfirmedAt } = props.sync.state
  if (view.value === 'paused') return lastSynced(lastConfirmedAt)
  if (view.value === 'conflicts') {
    if (saving.value || exchanging) return 'Checking Google Drive…'
    const reason = offline.value ? 'This device is offline.'
      : outcome?.kind !== 'choices' ? describeFailure(outcome)
        : changed.value ? 'Something changed while you were deciding. Check everything again before you save.' : undefined
    return reason ? `${reason} Your choices here are not saved yet.` : ''
  }
  if (view.value !== 'connected') return ''
  if (exchanging) return 'Connected to Google Drive. Syncing…'
  const failure = offline.value ? offlineMessage : describeFailure(outcome)
  return `${failure ?? 'Connected to Google Drive.'} ${lastSynced(lastConfirmedAt)}`
})

const nothingSent = 'Nothing was transferred.'
const problems: Record<Exclude<AuthoriseResult['kind'], 'connected'>, string> = {
  cancelled: `Google sign-in was cancelled. ${nothingSent}`,
  refused: `Google did not give permission. ${nothingSent} Sync needs access to the app’s own hidden folder.`,
  blocked: `The browser blocked Google’s window. ${nothingSent} Allow pop-ups for this app, then try again.`,
  notReady: `Google could not be reached. ${nothingSent} Check your connection, then try again.`,
  unavailable: `Google could not be reached. ${nothingSent} Check your connection, then try again.`,
  unverified: `Google did not identify the account. ${nothingSent} Try again.`,
  differentAccount: `This device is connected to a different Google account. ${nothingSent} Choose the account you connected before.`,
  disconnected: `This device was disconnected in another window. ${nothingSent}`,
}

async function loadGoogle() {
  if (google.value !== 'idle') return
  google.value = 'loading'
  problem.value = ''
  const loaded = await props.sync.prepare()
  google.value = loaded ? 'ready' : 'idle'
  if (!loaded) problem.value = problems.notReady
}

/** Ask for access before awaiting anything, or the browser can block Google's window. */
async function connect() {
  if (waiting.value || google.value === 'loading') return
  if (google.value === 'idle') return loadGoogle()
  waiting.value = true
  problem.value = ''
  try {
    const { kind } = await props.sync.connect({ chooseAccount: view.value === 'connect' || chooseAnother.value })
    chooseAnother.value = kind === 'differentAccount'
    if (kind !== 'connected') problem.value = problems[kind]
  } catch (cause) {
    reportError('Connect sync', cause)
    problem.value = 'Could not save the connection on this device. Try again.'
  } finally {
    waiting.value = false
  }
}

/** A request during an exchange is useful too, because it can repeat one that fails or pick up later changes. */
async function syncNow() {
  problem.value = ''
  offline.value = false
  const { kind } = await props.sync.exchangeNow()
  // Lost access changes the view, which explains itself.
  if (kind === 'notReady') offline.value = true
  else if (kind === 'disconnected' && view.value === 'connect') problem.value = 'This device was disconnected in another window.'
}
async function resolve(choices: MergeChoices) {
  if (saving.value) return
  saving.value = true
  problem.value = ''
  offline.value = changed.value = false
  const { kind } = await props.sync.resolve(choices)
  saving.value = false
  offline.value = kind === 'notReady' && !props.sync.state.paused
  await nextTick()
  // The explanation is above a form that can be long.
  if (!left && props.sync.state.question) message.value?.focus()
}
watch(() => props.sync.state.question?.basis, async (next, previous) => {
  changed.value = !!next && !!previous
  const focused = document.activeElement
  if (!changed.value || !message.value?.closest('dialog')?.contains(focused)) return
  await nextTick()
  // A new question can hide the field in use, such as when the note has since been deleted.
  if (!left && !focused?.isConnected) message.value?.focus()
})
watch(() => props.sync.state.exchanging, exchanging => { if (exchanging) offline.value = false })

async function answer(add: boolean) {
  if (answering.value) return
  answering.value = true
  problem.value = ''
  try {
    if (add) {
      const { kind } = await props.sync.confirmJoin()
      if (kind === 'disconnected') problem.value = problems.disconnected
    } else if (await props.sync.declineJoin()) {
      if (!left) close()
    } else problem.value = 'The history was already added in another window. This device stays connected.'
  } catch (cause) {
    reportError('Answer sync join', cause)
    problem.value = 'Could not save your choice. Try again.'
  } finally {
    answering.value = false
  }
}

watch(view, async (next, previous) => {
  // Someone connected here has already agreed to contact Google.
  if (next === 'paused') void loadGoogle()
  if (!previous) return
  await nextTick()
  // A control that disappears takes focus with it. Otherwise leave focus alone.
  const active = document.activeElement
  if (!left && (!message.value?.closest('dialog')?.contains(active) || active?.closest('[hidden]'))) message.value?.focus()
}, { immediate: true })

onBeforeUnmount(() => {
  left = true
  if (waiting.value) props.sync.cancelConnect()
})
</script>

<template>
  <AppDialog
    open
    title="Sync"
    :busy="saving && !!sync.state.question"
    @cancel="close"
  >
    <div
      ref="message"
      class="sync-message"
      tabindex="-1"
    >
      <!-- The question and the paused state can arrive while focus is already here, so announce them. -->
      <div role="status">
        <template v-if="view === 'connect'">
          <p>Keep your notes, reviews and settings the same on all your devices. Sync stores a copy in a hidden folder in your Google Drive.</p>
          <p>The app cannot see your other files. Everything still works offline and without an account.</p>
        </template>
        <p v-else-if="view === 'paused'">
          Sync paused. Your changes stay on this device until you reconnect to Google.
        </p>
        <template v-else-if="view === 'join'">
          <p>This Google account already has learning history. Add it to this device?</p>
          <p>It will be combined with everything on this device and sent to your other devices. Until you choose, nothing is added or sent.</p>
        </template>
        <template v-else-if="view === 'conflicts'">
          <p>Your devices disagree. Choose what to keep on all of them.</p>
          <p>Each device keeps its own until you save. Everything you do not choose stays in your history.</p>
        </template>
      </div>
      <p role="status">
        {{ progress }}
      </p>
      <p role="alert">
        {{ problem }}
      </p>
    </div>
    <!-- Stays mounted while paused, so that reconnecting keeps what was typed. -->
    <SyncConflicts
      v-if="sync.state.question"
      :hidden="view !== 'conflicts'"
      :question="sync.state.question"
      :saving="saving"
      @cancel="close"
      @save="resolve"
    />
    <div
      v-if="view === 'join'"
      key="join"
      class="form-actions"
    >
      <button
        type="button"
        :aria-disabled="answering"
        @click="answer(false)"
      >
        Stay disconnected
      </button>
      <button
        type="button"
        class="button-primary"
        :aria-disabled="answering"
        @click="answer(true)"
      >
        Add history
      </button>
    </div>
    <div
      v-else-if="view !== 'conflicts'"
      key="connect"
      class="form-actions"
    >
      <button
        type="button"
        @click="close"
      >
        {{ view === 'connected' ? 'Close' : 'Cancel' }}
      </button>
      <button
        v-if="view !== 'connected'"
        type="button"
        class="button-primary"
        :aria-disabled="waiting || google === 'loading'"
        @click="connect"
      >
        {{ connectLabel }}
      </button>
      <button
        v-else
        type="button"
        class="button-primary"
        @click="syncNow"
      >
        Sync now
      </button>
    </div>
  </AppDialog>
</template>

<style scoped>
/* The live regions stay in place while empty, without taking up space. */
.sync-message > :not(:first-child, :empty), .sync-message > div > p + p { margin-top: var(--space-3); }
.sync-message:focus { outline: none; }
</style>
