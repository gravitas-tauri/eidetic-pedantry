<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, provide, reactive, ref, shallowRef, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { validPreferences } from './core/preferences'
import { useCloseSettingsDialog } from './app/useCloseSettingsDialog'
import AppDialog from './shared/ui/AppDialog.vue'
import AppHeader from './app/AppHeader.vue'
import { pageHeaderKey } from './shared/ui/pageHeader'
import type { PageHeader } from './shared/ui/pageHeader'
import { pwaState, reloadForUpdate } from './app/pwa'
import { createServices, servicesKey, IncompatibleData } from './app/providers'
import type { Services } from './app/providers'
import { purgeIndexedDbStorage } from './infra/storage/indexeddb'
import { databaseName, demoMode } from './infra/storage/storageMode'
import { reportError } from './shared/reportError'

const services = shallowRef<Services | null>(null)
const incompatible = ref(false)
const upgradeBlocked = ref(false)
const storageError = shallowRef(false)
const themeError = ref(false)
const opening = ref(true)
const removedButCannotOpen = ref(false)
const invalidated = ref(false)
const route = useRoute()
const router = useRouter()
const purgeState = ref<'confirm' | 'pending' | 'blocked' | 'failed' | 'complete'>('confirm')
const warning = ref<HTMLElement>()
const storageMessage = ref<HTMLElement>()
const message = ref<HTMLElement | null>(null)
const header = ref<InstanceType<typeof AppHeader> | null>(null)
const pageHeader = reactive<PageHeader>({ title: null, session: null, form: false })
provide(servicesKey, services)
provide(pageHeaderKey, pageHeader)

const purging = computed(() => purgeState.value === 'pending' || purgeState.value === 'blocked')
const showTabs = computed(() => !storageError.value && !invalidated.value && !purging.value && !route.meta.hideTabs)
const title = computed(() => {
  if (storageError.value) return 'Storage unavailable'
  if (pageHeader.title) return pageHeader.title
  if (pageHeader.session) return `Card ${pageHeader.session.position} of ${pageHeader.session.total}`
  return route.meta.title ?? ''
})

function invalidate() {
  services.value?.lexicons?.stop()
  services.value = null
  invalidated.value = true
}

async function openStorage() {
  try {
    services.value = await createServices(invalidate)
    themeError.value = false
    try {
      const { preferences } = await services.value.storage.readSettings()
      document.documentElement.dataset.theme = validPreferences(preferences) ? preferences.theme : 'light'
    } catch (cause) {
      reportError('Load theme', cause)
      themeError.value = route.name !== 'data' && !route.meta.dialog
    }
    void services.value?.lexicons?.check()
    incompatible.value = false
    storageError.value = false
  } catch (cause) {
    upgradeBlocked.value = cause instanceof DOMException && cause.name === 'UpgradeBlockedError'
    incompatible.value = cause instanceof IncompatibleData
    if (!incompatible.value && !upgradeBlocked.value) reportError('Open local storage', cause)
    storageError.value = true
  }
}

onMounted(async () => {
  try {
    if (import.meta.env.DEV && demoMode) {
      await purgeIndexedDbStorage(() => { upgradeBlocked.value = true; storageError.value = true }, databaseName)
      localStorage.removeItem('study.filters.demo.v1')
    }
    await openStorage()
    if (import.meta.env.DEV && demoMode && services.value) {
      const { seedDemo } = await import('./demo/seed')
      await seedDemo(services.value)
    }
  } catch (cause) {
    services.value?.closeStorage?.()
    services.value = null
    reportError('Load demo data', cause)
    storageError.value = true
  } finally {
    opening.value = false
  }
})
const removeGuard = router.beforeEach(() => purgeState.value !== 'pending' && purgeState.value !== 'blocked')
onBeforeUnmount(() => { removeGuard(); services.value?.closeStorage?.() })
watch(() => route.name, () => {
  if (route.name === 'data' || route.meta.dialog) themeError.value = false
  purgeState.value = 'confirm'
})
// The app name appears only in the browser tab title and the installed app's name.
watch(title, value => { document.title = value ? `${value} · Eidetic Pedantry` : 'Eidetic Pedantry' }, { immediate: true })
// After navigating, focus moves to the page title. Pages that focus something later, such as a result, take precedence.
watch(() => route.fullPath, async (_, previous) => {
  if (route.meta.dialog) return
  const opener = router.resolve(previous).meta.dialog
  await nextTick()
  if (opener && (route.name === 'data' || storageError.value)) {
    const row = document.querySelector<HTMLElement>(`[data-dialog~="${opener}"]`)
    if (row) return row.focus()
  }
  header.value?.focusTitle()
})

async function focusMessage() {
  await nextTick()
  if (removedButCannotOpen.value) storageMessage.value?.focus()
  else message.value?.focus()
}

async function purge() {
  if (purgeState.value !== 'confirm') return
  purgeState.value = 'pending'
  void focusMessage()
  services.value?.closeStorage?.()
  services.value = null
  try {
    await purgeIndexedDbStorage(() => { purgeState.value = 'blocked' }, databaseName)
  } catch (cause) {
    reportError('Purge local data', cause)
    purgeState.value = 'failed'
    await openStorage()
    await focusMessage()
    return
  }
  await openStorage()
  if (storageError.value) {
    removedButCannotOpen.value = true
    purgeState.value = 'confirm'
    await focusMessage()
    return
  }
  purgeState.value = 'complete'
  await focusMessage()
}

async function retry() {
  purgeState.value = 'confirm'
  await nextTick()
  warning.value?.focus()
}

const closePurge = useCloseSettingsDialog()
</script>

<template>
  <AppHeader
    ref="header"
    :title="title"
    :area="route.meta.area"
    :back="route.meta.back"
    :action="services ? route.meta.action : undefined"
    :session="pageHeader.session"
    :form="pageHeader.form"
    :show-tabs="showTabs"
  />
  <div
    v-if="pwaState.updateAvailable && !purging"
    class="update-notice"
    role="status"
  >
    <p>A new version is available. Save your work before reloading.</p>
    <button
      type="button"
      class="button-small"
      :aria-disabled="pwaState.updating"
      @click="reloadForUpdate"
    >
      {{ pwaState.updating ? 'Updating…' : 'Reload to update' }}
    </button>
  </div>
  <p
    v-if="pwaState.error"
    class="update-notice"
    role="alert"
  >
    {{ pwaState.error }}
  </p>
  <p
    v-if="themeError"
    role="alert"
  >
    Could not load the theme. Open Settings to try again.
  </p>
  <main
    class="page"
    :class="{ 'has-tabs': showTabs && !pageHeader.session }"
  >
    <p
      v-if="invalidated"
      role="alert"
    >
      Local data changed in another window. Reload this window before continuing.
    </p>
    <div
      v-else-if="storageError"
      role="alert"
    >
      <p
        v-if="upgradeBlocked"
        ref="storageMessage"
        tabindex="-1"
      >
        Close other windows of this app, then reload this window to finish opening your local data.
      </p>
      <p
        v-else-if="incompatible"
        ref="storageMessage"
        tabindex="-1"
      >
        This app cannot read the stored data format. Your data is unchanged.
        Open a compatible version to make a backup before removing any local data.
      </p>
      <p
        v-else
        ref="storageMessage"
        tabindex="-1"
      >
        {{ removedButCannotOpen ? 'Local data was removed, but storage could not be opened. Check your browser settings and reload.' : 'Local storage could not be opened. Check your browser settings and reload to try again.' }}
      </p>
      <button
        v-if="!removedButCannotOpen && !upgradeBlocked"
        type="button"
        data-dialog="purge"
        aria-haspopup="dialog"
        @click="router.push({ name: 'purge' })"
      >
        Purge local data
      </button>
    </div>
    <p
      v-else-if="(demoMode && opening) || !services"
      role="status"
    >
      Opening local storage…
    </p>
    <RouterView v-else />
    <AppDialog
      v-if="route.name === 'purge' && !opening && !invalidated && !removedButCannotOpen && !upgradeBlocked"
      open
      title="Purge local data"
      :busy="purging"
      @cancel="closePurge"
    >
      <template v-if="purgeState === 'confirm'">
        <p
          ref="warning"
          class="purge-warning"
          tabindex="-1"
        >
          This permanently removes all notes, cards, review history and settings on this device. This cannot be undone in the app. Saved backup and note files are not removed.
        </p>
        <button
          v-if="services"
          class="purge-backup"
          type="button"
          aria-haspopup="dialog"
          @click="router.replace({ name: 'backup' })"
        >
          Back up data
        </button>
        <p v-else>
          Local storage must open before a backup can be made.
        </p>
        <div class="form-actions">
          <button
            type="button"
            @click="closePurge"
          >
            Cancel
          </button>
          <button
            type="button"
            class="button-danger"
            @click="purge"
          >
            Purge local data
          </button>
        </div>
      </template>
      <p
        v-else-if="purging"
        ref="message"
        tabindex="-1"
        role="status"
      >
        {{ purgeState === 'blocked' ? 'Close other windows of this app to finish removing local data. Removal is still pending.' : 'Removing local data…' }}
      </p>
      <template v-else-if="purgeState === 'failed'">
        <p
          ref="message"
          tabindex="-1"
          role="alert"
        >
          Could not remove local data. Nothing was removed. Please try again.
        </p>
        <div class="form-actions">
          <button
            type="button"
            @click="closePurge"
          >
            Cancel
          </button>
          <button
            type="button"
            class="button-primary"
            @click="retry"
          >
            Try again
          </button>
        </div>
      </template>
      <template v-else>
        <p
          ref="message"
          tabindex="-1"
          role="status"
        >
          Local data removed from this device.
        </p>
        <nav
          class="form-actions"
          aria-label="After removing local data"
        >
          <RouterLink
            class="button"
            replace
            :to="{ name: 'study' }"
          >Study</RouterLink>
          <RouterLink
            class="button"
            replace
            :to="{ name: 'note-import' }"
          >Import notes</RouterLink>
          <RouterLink
            class="button"
            replace
            :to="{ name: 'restore' }"
          >Restore backup</RouterLink>
        </nav>
      </template>
    </AppDialog>
  </main>
</template>

<style>
@import './shared/ui/tokens.css';
@import './shared/ui/base.css';

.page {
  width: 100%; max-width: var(--content-max); margin: 0 auto;
  padding: var(--space-4) var(--space-4) calc(var(--space-6) + env(safe-area-inset-bottom));
}
.page.has-tabs { padding-bottom: calc(var(--tabs-height) + var(--space-6) + env(safe-area-inset-bottom)); }
.purge-backup { width: 100%; }
.purge-warning {
  padding: var(--space-3); border-radius: var(--radius-md);
  background: var(--color-danger-soft); color: var(--color-danger);
}
.update-notice {
  display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: var(--space-3);
  width: min(calc(100% - 2 * var(--space-4)), calc(var(--content-max) - 2 * var(--space-6))); margin: var(--space-3) auto 0; padding: var(--space-3) var(--space-4);
  background: var(--color-surface-muted); border-radius: var(--radius-md);
}
@media (min-width: 768px) {
  .page, .page.has-tabs { padding: var(--space-6); }
}
</style>
