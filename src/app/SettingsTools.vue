<script setup lang="ts">
import { inject } from 'vue'
import { servicesKey } from './providers'
import ListRow from '../shared/ui/ListRow.vue'

/* global __BUILD_TIMESTAMP__, __APP_VERSION__ */
const version = __APP_VERSION__
const buildTimestamp = __BUILD_TIMESTAMP__
const services = inject(servicesKey)?.value
const lexicons = services?.lexicons
const sync = services?.sync
const tools = [
  { to: 'backup', title: 'Back up data', detail: 'Save your notes, history and settings to a file.' },
  { to: 'restore', title: 'Restore backup', detail: 'Merge a backup with your existing data.' },
  { to: 'purge', title: 'Purge local data', detail: 'Delete all study data and settings on this device.' },
]
</script>

<template>
  <h2>Data</h2>
  <p class="muted">
    Your notes and review history {{ sync?.state.connection && !sync.state.joinNeeded ? 'are saved on this device. Sync copies them to your Google Drive.' : 'stay on this device.' }}
  </p>
  <div class="rows">
    <ListRow
      v-for="tool in tools"
      :key="tool.to"
      :data-dialog="tool.to"
      :title="tool.title"
      :detail="tool.detail"
      :danger="tool.to === 'purge'"
      cue="dialog"
      @click="$router.push({ name: tool.to })"
    />
  </div>
  <section
    v-if="lexicons && (lexicons.statuses.length || lexicons.failed)"
    class="lexicons"
    aria-labelledby="lexicons-heading"
  >
    <div class="lexicons-header">
      <h2 id="lexicons-heading">
        Lexicons
      </h2>
      <button
        type="button"
        :aria-disabled="lexicons.busy"
        @click="lexicons.check()"
      >
        Check now
      </button>
    </div>
    <div role="status">
      <p v-if="lexicons.failed">
        Could not check local lexicon data. Try again.
      </p>
      <ul
        v-if="lexicons.statuses.length"
        role="list"
      >
        <li
          v-for="item in lexicons.statuses"
          :key="item.language"
        >
          <h3>{{ item.name }}</h3>
          <p>{{ lexicons.busy ? 'Checking…' : item.message }}</p>
          <p
            v-if="item.version"
            class="muted"
          >
            {{ item.updated ? 'Updated to' : 'Version' }} {{ item.version }}
          </p>
          <p class="muted">
            <span v-if="item.sourceDate">Source date {{ item.sourceDate }} · </span>
            {{ item.credit }}
          </p>
        </li>
      </ul>
    </div>
  </section>
  <h2>About</h2>
  <p class="muted">
    Version {{ version }} ·
    Build: <time :datetime="buildTimestamp">{{ buildTimestamp }}</time>
  </p>
</template>

<style scoped>
.lexicons-header { display: flex; align-items: center; justify-content: space-between; gap: var(--space-2); flex-wrap: wrap; }
.lexicons-header button { font-size: var(--text-sm); padding-inline: var(--space-3); }
.lexicons [role="status"], .lexicons ul { margin: 0; }
.lexicons ul { list-style: none; padding: 0; }
.lexicons li { padding-block: var(--space-2); border-bottom: 1px solid var(--color-line); overflow-wrap: anywhere; }
.lexicons h3 { font-size: var(--text-lg); line-height: 1.25; }
.lexicons li p { font-size: var(--text-sm); }
</style>
