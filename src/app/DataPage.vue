<script setup lang="ts">
import { inject } from 'vue'
import { servicesKey } from './providers'
/* global __BUILD_TIMESTAMP__ */
import AppIcon from '../shared/ui/AppIcon.vue'
import type { IconName } from '../shared/ui/AppIcon.vue'

const lexicons = inject(servicesKey)?.value?.lexicons
const buildTimestamp = __BUILD_TIMESTAMP__

const tools: readonly { to: string, icon: IconName, title: string, description: string, danger?: true }[] = [
  { to: 'settings', icon: 'settings', title: 'Settings', description: 'Choose a theme and set session defaults.' },
  { to: 'note-import', icon: 'upload', title: 'Import notes', description: 'Add notes from a CSV, TSV or app note file.' },
  { to: 'backup', icon: 'download', title: 'Back up data', description: 'Save your notes, history and settings to a file.' },
  { to: 'restore', icon: 'restore', title: 'Restore backup', description: 'Merge a backup with your existing data.' },
  { to: 'purge', icon: 'trash', title: 'Purge local data', description: 'Delete all study data and settings on this device.', danger: true },
]
</script>

<template>
  <p class="muted">
    Your notes and review history stay on this device.
  </p>
  <ul
    class="tools"
    role="list"
  >
    <li
      v-for="tool in tools"
      :key="tool.to"
    >
      <RouterLink
        :class="{ danger: tool.danger }"
        :to="{ name: tool.to }"
        :aria-labelledby="tool.to + '-label'"
        :aria-describedby="tool.to + '-description'"
      >
        <AppIcon :name="tool.icon" />
        <span :id="tool.to + '-label'">{{ tool.title }}</span>
        <AppIcon name="arrow" />
        <span
          :id="tool.to + '-description'"
          class="muted"
        >{{ tool.description }}</span>
      </RouterLink>
    </li>
  </ul>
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
  <p class="muted build">
    Build: <time :datetime="buildTimestamp">{{ buildTimestamp }}</time>
  </p>
</template>

<style scoped>
.tools { list-style: none; padding: 0; }
.tools li { border-bottom: 1px solid var(--color-line); }
.tools a {
  display: grid; grid-template-columns: auto 1fr auto; align-items: center;
  gap: var(--space-1) var(--space-3); padding: var(--space-3) var(--space-1);
  text-decoration: none; overflow-wrap: anywhere;
}
.tools a:hover { background: var(--color-surface-muted); }
.tools .muted { grid-column: 2 / -1; font-weight: 400; }
.tools .danger { color: var(--color-danger); }
.lexicons-header { display: flex; align-items: center; justify-content: space-between; gap: var(--space-2); flex-wrap: wrap; }
.lexicons-header button { font-size: var(--text-sm); padding-inline: var(--space-3); }
.lexicons [role="status"], .lexicons ul { margin: 0; }
.lexicons ul { list-style: none; padding: 0; }
.lexicons li { padding-block: var(--space-2); border-bottom: 1px solid var(--color-line); overflow-wrap: anywhere; }
.lexicons h3 { font-size: var(--text-lg); line-height: 1.25; }
.lexicons li p { font-size: var(--text-sm); }
.build { text-align: center; }
</style>
