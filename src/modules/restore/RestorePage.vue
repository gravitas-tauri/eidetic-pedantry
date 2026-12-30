<script setup lang="ts">
import { nextTick, onUnmounted, ref, shallowRef, watch } from 'vue'
import { onBeforeRouteLeave } from 'vue-router'
import { checkBackup, count, decodeBackup, describeFormatProblem, describeProblem, diagnoseBackupProblem } from './index'
import type { BackupReader, ProblemText, RestoreServices } from './index'
import { expectationOf, StaleRestoreError } from '../../core/restore'
import type { RestorePlan, RestoreProblem, RestoreSource } from '../../core/restore'
import { reportError } from '../../shared/reportError'
import type { Settings } from '../../core/storage'

const emit = defineEmits<{ writing: [boolean], restored: [Settings | undefined] }>()
const props = defineProps<{ services: RestoreServices; read: BackupReader }>()

type State = 'idle' | 'checking' | 'preview' | 'nothing' | 'problem' | 'failed' | 'writing' | 'restored'
const settingNames: Record<string, string> = {
  activeLanguages: 'Active languages',
  enabledCardTypes: 'Card types',
  studySession: 'Study session',
  theme: 'Theme',
  strictness: 'Strictness',
}

function describeValue(value: unknown) {
  if (value && typeof value === 'object' && 'size' in value && 'minimumNew' in value && Object.keys(value).length === 2) {
    return `${value.size} cards · minimum new cards: ${value.minimumNew}`
  }
  if (Array.isArray(value)) return value.join(', ')
  return typeof value === 'string' ? value : JSON.stringify(value)
}

const choices = ref<string[]>([])
const state = ref<State>('idle')
const fileName = ref('')
const backup = shallowRef<RestoreSource | null>(null)
const plan = shallowRef<RestorePlan | null>(null)
const problem = shallowRef<ProblemText | null>(null)
const message = ref('')
const copyMessage = ref('')
const showDetails = ref(false)
const detailsBox = ref<HTMLTextAreaElement>()
const focusTarget = ref<HTMLElement>()
const fileInput = ref<HTMLInputElement>()
const lifetime = new AbortController()
const failedText = 'Could not restore the backup. Nothing was changed. Please try again.'

watch(() => state.value === 'writing', writing => emit('writing', writing), { flush: 'sync' })
onBeforeRouteLeave(() => state.value !== 'writing')
onUnmounted(() => {
  lifetime.abort()
  backup.value = null
  plan.value = null
})

async function focus(target: 'status' | 'input' = 'status') {
  await nextTick()
  ;(target === 'input' ? fileInput.value : focusTarget.value)?.focus()
}

function show(next: State, text = '') {
  message.value = text
  copyMessage.value = ''
  showDetails.value = false
  state.value = next
  void focus()
}

function restoreCount(plan: RestorePlan) {
  if (plan.events.length) return count(plan.events.length, 'event')
  if (plan.settingKeys.length) return count(plan.settingKeys.length, 'setting')
  if (!plan.history.length) return count(plan.savedLexemes.length, 'saved lexeme')
  return count(plan.history.length, 'settings history record')
}

function showProblem(found: RestoreProblem) {
  if (found.kind === 'backup') reportError('Check backup', diagnoseBackupProblem(found))
  problem.value = describeProblem(found)
  backup.value = null
  show('problem')
}

async function check(notice = '') {
  if (!backup.value) return
  state.value = 'checking'
  message.value = ''
  try {
    const result = await checkBackup(props.services, backup.value, lifetime.signal)
    if (!result) return
    if (!result.ok) return showProblem(result.problem)
    choices.value = []
    plan.value = result.plan
    if (!result.plan.events.length && !result.plan.settingKeys.length && !result.plan.history.length && !result.plan.savedLexemes.length) {
      backup.value = null
      return show('nothing')
    }
    show('preview', notice)
  } catch (error) {
    if (lifetime.signal.aborted) return
    reportError('Check backup', error instanceof Error ? error.name : 'Unknown failure')
    backup.value = null
    show('failed', failedText)
  }
}

async function choose(event: Event) {
  const input = event.target as HTMLInputElement
  const selected = input.files?.[0]
  if (!selected || state.value === 'checking' || state.value === 'writing') return
  state.value = 'checking'
  message.value = ''
  let bytes: Uint8Array
  try {
    bytes = new Uint8Array(await selected.arrayBuffer())
  } catch {
    if (!lifetime.signal.aborted) show('failed', 'Could not read this file. Choose it again or choose another file.')
    return
  }
  if (lifetime.signal.aborted) return
  try {
    backup.value = decodeBackup(bytes, props.read)
  } catch (error) {
    problem.value = { heading: 'This file is not a backup this app can restore.', report: describeFormatProblem(error), details: '' }
    return show('problem')
  }
  fileName.value = selected.name
  await check()
}

// A failed refresh must never report a committed restore as a failed write.
async function refreshSettings() {
  try {
    const settings = await props.services.storage.readSettings()
    if (!lifetime.signal.aborted) emit('restored', settings)
  } catch (error) {
    reportError('Refresh restored settings', error instanceof Error ? error.name : 'Unknown failure')
    emit('restored', undefined)
    return 'Could not refresh settings. Close this dialog and try loading settings again.'
  }
}

async function restore() {
  if (state.value !== 'preview' || !plan.value || !backup.value) return
  state.value = 'writing'
  message.value = ''
  try {
    await props.services.storage.restoreBackup(backup.value, expectationOf(plan.value, [...choices.value]))
    backup.value = null
    show('restored', await refreshSettings())
  } catch (error) {
    if (error instanceof StaleRestoreError) {
      await check('Data on this device changed while you were deciding. Check the new numbers and restore again.')
      return
    }
    reportError('Restore backup', error instanceof Error ? error.name : 'Unknown failure')
    show('preview', failedText)
  }
}

function chooseAnother() {
  backup.value = null
  plan.value = null
  problem.value = null
  message.value = ''
  state.value = 'idle'
  void focus('input')
}

async function copyDetails() {
  if (!problem.value?.details) return
  try {
    await navigator.clipboard.writeText(problem.value.details)
    copyMessage.value = 'Details copied.'
  } catch {
    // Show the full IDs, which the report shortens, ready to copy by hand.
    copyMessage.value = 'Could not copy. Select the full details below and copy them.'
    showDetails.value = true
    await nextTick()
    detailsBox.value?.focus()
    detailsBox.value?.select()
  }
}
</script>

<template>
  <p class="muted">
    Restoring adds what is in the backup to this device. It preserves your history and asks you to resolve conflicting settings.
  </p>
  <div aria-live="polite">
    <p
      v-if="state === 'checking'"
      role="status"
    >
      Checking backup…
    </p>
    <p
      v-if="state === 'writing'"
      role="status"
    >
      Restoring…
    </p>
    <div
      v-if="(state === 'preview' || state === 'writing') && plan"
      ref="focusTarget"
      class="panel form-panel"
      tabindex="-1"
    >
      <p v-if="message">
        {{ message }}
      </p>
      <p>
        {{ fileName }} · {{ count(plan.events.length + plan.alreadyPresent, 'event') }} · {{ plan.events.length.toLocaleString('en-US') }} to add · {{ plan.alreadyPresent.toLocaleString('en-US') }} already on this device
      </p>
      <p>Decks on this device: {{ plan.decksBefore.toLocaleString('en-US') }} now, {{ plan.decksAfter.toLocaleString('en-US') }} after restoring</p>
      <p v-if="plan.deckDeletions">
        {{ count(plan.deckDeletions, 'deck deletion') }} to add to history
      </p>
      <p>Notes on this device: {{ plan.notesBefore.toLocaleString('en-US') }} now, {{ plan.notesAfter.toLocaleString('en-US') }} after restoring</p>
      <p>
        Settings: {{ plan.settingKeys.length.toLocaleString('en-US') }} to add<span v-if="!plan.history.length"> · {{ plan.keptSettings.toLocaleString('en-US') }} kept as set on this device</span>
      </p>
      <p v-if="plan.savedLexemes.length">
        {{ count(plan.savedLexemes.length, 'saved lexeme') }} to restore.
      </p>
      <p v-if="plan.history.length">
        {{ count(plan.history.length, 'settings history record') }} to add.
      </p>
      <fieldset
        v-for="(conflict, index) in plan.conflicts"
        :key="conflict.key"
        :disabled="state === 'writing'"
      >
        <legend>{{ settingNames[conflict.key] }} · Choose one to keep</legend>
        <label
          v-for="option in conflict.options"
          :key="option.id"
        >
          <input
            v-model="choices[index]"
            type="radio"
            :name="conflict.key"
            :value="option.id"
          >
          {{ describeValue(option.value) }} · {{ option.reportedAt ?? 'Time unknown' }}
        </label>
      </fieldset>
      <button
        type="button"
        class="button-primary"
        :disabled="state === 'writing' || plan.conflicts.some((_, index) => !choices[index])"
        @click="restore"
      >
        Restore {{ restoreCount(plan) }}
      </button>
      <button
        type="button"
        :disabled="state === 'writing'"
        @click="chooseAnother"
      >
        Choose another file
      </button>
    </div>
    <div
      v-if="state === 'restored' && plan"
      class="panel"
    >
      <p
        ref="focusTarget"
        tabindex="-1"
      >
        Backup restored · {{ count(plan.events.length, 'event') }} added · {{ count(plan.settingKeys.length, 'setting') }} added · <span v-if="plan.history.length">{{ count(plan.history.length, 'settings history record') }} added · </span><span v-if="plan.savedLexemes.length">{{ count(plan.savedLexemes.length, 'saved lexeme') }} restored · </span>{{ count(plan.notesAfter, 'note') }} on this device
      </p>
      <p v-if="message">
        {{ message }}
      </p>
      <p>
        <RouterLink
          replace
          :to="{ name: 'library' }"
        >Library</RouterLink>
      </p>
    </div>
    <p
      v-if="state === 'nothing'"
      ref="focusTarget"
      tabindex="-1"
    >
      Everything in this backup is already on this device. Nothing needs restoring.
    </p>
  </div>
  <p
    v-if="state === 'failed'"
    ref="focusTarget"
    role="alert"
    class="error-text"
    tabindex="-1"
  >
    {{ message }}
  </p>
  <div
    v-if="state === 'problem' && problem"
    role="alert"
    class="panel panel-danger"
  >
    <p
      ref="focusTarget"
      tabindex="-1"
    >
      {{ problem.heading }}
    </p>
    <p>{{ problem.report }}</p>
    <button
      v-if="problem.details"
      type="button"
      @click="copyDetails"
    >
      Copy details
    </button>
    <p v-if="copyMessage">
      {{ copyMessage }}
    </p>
    <p v-if="showDetails">
      <label>Problem details
        <textarea
          ref="detailsBox"
          readonly
          rows="4"
          :value="problem.details"
        />
      </label>
    </p>
  </div>
  <p v-if="state === 'idle' || state === 'nothing' || state === 'problem' || state === 'failed'">
    <label class="file-picker">{{ state === 'idle' ? 'Choose backup file' : 'Choose another file' }}
      <input
        ref="fileInput"
        type="file"
        accept=".json,application/json"
        @change="choose"
      >
    </label>
  </p>
</template>

<style scoped>
fieldset { min-width: 0; }
fieldset label { display: block; padding: .5rem 0; overflow-wrap: anywhere; }
textarea { display: block; width: 100%; box-sizing: border-box; }
</style>
