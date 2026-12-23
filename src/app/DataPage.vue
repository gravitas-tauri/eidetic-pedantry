<script setup lang="ts">
import { inject } from 'vue'
import { servicesKey } from './providers'
/* global __BUILD_TIMESTAMP__ */
import AppIcon from '../shared/ui/AppIcon.vue'
import type { IconName } from '../shared/ui/AppIcon.vue'

const lexicons = inject(servicesKey)?.value?.lexicons
const buildTimestamp = __BUILD_TIMESTAMP__

const tools: readonly { to: string, icon: IconName, title: string, description: string, danger?: true }[] = [
  { to: 'note-import', icon: 'upload', title: 'Import notes', description: 'Add notes from a CSV, TSV or app note file.' },
  { to: 'backup', icon: 'download', title: 'Back up data', description: 'Save notes, review history and settings to a file.' },
  { to: 'restore', icon: 'restore', title: 'Restore backup', description: 'Add a backup’s data to this device. Nothing here is removed.' },
  { to: 'purge', icon: 'trash', title: 'Purge local data', description: 'Remove all notes, cards, review history and settings from this device.', danger: true },
]
</script>

<template>
  <p class="muted">
    Your notes and review history stay on this device.
  </p>
  <RouterLink
    class="button"
    :to="{ name: 'settings' }"
  >
    Settings <AppIcon name="arrow" />
  </RouterLink>
  <ul class="tools">
    <li
      v-for="tool in tools"
      :key="tool.to"
      class="panel"
      :class="{ 'panel-danger': tool.danger }"
    >
      <h2 class="panel-heading">
        <AppIcon :name="tool.icon" />{{ tool.title }}
      </h2>
      <p class="muted">
        {{ tool.description }}
      </p>
      <RouterLink
        class="button"
        :class="{ danger: tool.danger }"
        :to="{ name: tool.to }"
      >
        {{ tool.title }} <AppIcon name="arrow" />
      </RouterLink>
    </li>
  </ul>
  <section
    v-if="lexicons && (lexicons.statuses.length || lexicons.failed)"
    class="panel"
    aria-labelledby="lexicons-heading"
  >
    <h2
      id="lexicons-heading"
      class="panel-heading"
    >
      Lexicons
    </h2>
    <div role="status">
      <p v-if="lexicons.failed">
        Could not check local lexicon data. Try again.
      </p>
      <div
        v-for="item in lexicons.statuses"
        :key="item.language"
      >
        <p>{{ item.name }}: {{ item.updated ? 'updated to ' : '' }}{{ item.version ? item.version + '. ' : '' }}{{ lexicons.busy ? 'Checking…' : item.message }}</p>
        <p class="muted">
          <span v-if="item.sourceDate">Source date {{ item.sourceDate }} · </span>
          {{ item.credit }}
        </p>
      </div>
    </div>
    <button
      type="button"
      class="button"
      :aria-disabled="lexicons.busy"
      @click="lexicons.check()"
    >
      Check now
    </button>
  </section>
  <p class="muted build">
    Build: <time :datetime="buildTimestamp">{{ buildTimestamp }}</time>
  </p>
</template>

<style scoped>
.tools { list-style: none; padding: 0; display: grid; gap: var(--space-3); }
.tools li { display: flex; flex-direction: column; gap: var(--space-3); }
.tools p { flex: 1; }
.tools .button.danger { color: var(--color-danger); }
.build { text-align: center; }
@media (min-width: 768px) { .tools { grid-template-columns: 1fr 1fr; } }
</style>
