<script setup lang="ts">
import { computed, ref } from 'vue'
import AppIcon from '../shared/ui/AppIcon.vue'
import { useRoute } from 'vue-router'
import { areas } from './router'
import type { Area } from './router'
import type { PageHeader } from '../shared/ui/pageHeader'

const props = defineProps<{
  title: string
  area?: Area
  back?: string
  session: PageHeader['session']
  form: PageHeader['form']
  showTabs: boolean
}>()

const heading = ref<HTMLElement | null>(null)
const route = useRoute()
const importOrigin = computed(() => route.name === 'note-import' && typeof route.query.fromDeck === 'string' && route.query.fromDeck)
const backLabel = computed(() => importOrigin.value ? 'Back to deck' : `Back to ${props.back === 'decks' ? 'Decks' : areas.find(item => item.to === props.back)?.label ?? 'previous page'}`)

defineExpose({ focusTitle: () => heading.value?.focus() })
</script>

<template>
  <header
    class="app-header"
    :class="{ 'in-session': session, 'in-form': form }"
  >
    <div
      id="page-header-start"
      class="header-start"
    />
    <RouterLink
      v-if="back && !session && !form"
      class="header-back"
      :to="importOrigin ? { name: 'deck', params: { deckId: importOrigin } } : { name: back }"
      :aria-label="backLabel"
    >
      <AppIcon name="back" />
    </RouterLink>
    <span
      v-else-if="!form"
      class="header-icon"
    >
      <AppIcon
        class="header-book"
        name="book"
      />
    </span>
    <h1
      ref="heading"
      class="header-title"
      tabindex="-1"
    >
      {{ title }}
    </h1>
    <div
      id="page-header-action"
      class="header-action"
    />
    <nav
      v-if="showTabs && !session"
      class="tabs"
      aria-label="Main"
    >
      <RouterLink
        v-for="item in areas"
        :key="item.area"
        :to="{ name: item.to }"
        :aria-current="item.area === area ? 'page' : undefined"
      >
        <AppIcon :name="item.area === 'data' ? 'settings' : item.area" />
        <span>{{ item.label }}</span>
      </RouterLink>
    </nav>
    <div
      v-if="session"
      class="progress"
      role="progressbar"
      aria-label="Session progress"
      aria-valuemin="0"
      :aria-valuemax="session.total"
      :aria-valuenow="session.position - 1"
    >
      <span :style="{ width: `${((session.position - 1) / session.total) * 100}%` }" />
    </div>
  </header>
</template>

<style scoped>
.app-header {
  position: sticky; top: 0; z-index: 10;
  display: flex; align-items: center; gap: var(--space-3);
  min-height: calc(var(--header-height) + env(safe-area-inset-top));
  padding: env(safe-area-inset-top) var(--space-4) 0;
  background: var(--color-bg);
  border-bottom: 1px solid var(--color-line);
}
.app-header.in-session { border-bottom-color: transparent; }
.header-icon {
  display: grid; place-items: center; flex: none;
  width: 36px; height: 36px; border-radius: var(--radius-sm);
  background: var(--color-brand); color: var(--color-accent);
}
.header-book { width: 18px; height: 18px; }
.header-back {
  display: grid; place-items: center; flex: none;
  width: 44px; height: 44px; margin-left: calc(-1 * var(--space-2));
  border-radius: var(--radius-sm); color: var(--color-ink);
}
.header-back:hover { background: var(--color-surface-muted); }
.header-title {
  flex: 1; min-width: 0;
  font-size: var(--text-lg); font-weight: 600; letter-spacing: -0.01em;
  white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
}
.in-form .header-title { text-align: center; }
.header-title:focus { outline: none; }
.header-action { display: flex; gap: var(--space-2); }
.header-start:empty, .header-action:empty { display: none; }
.progress { position: absolute; left: 0; right: 0; bottom: 0; height: 4px; background: var(--color-line); }
.progress > span { display: block; height: 100%; background: var(--color-brand); }
.tabs {
  position: fixed; left: 0; right: 0; bottom: 0; z-index: 10;
  display: grid; grid-template-columns: repeat(3, 1fr); gap: var(--space-2);
  padding: var(--space-2) var(--space-3) calc(var(--space-2) + env(safe-area-inset-bottom));
  background: var(--color-bg);
  border-top: 1px solid var(--color-line);
}
.tabs a {
  display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 2px;
  min-height: 48px; border-radius: var(--radius-md);
  color: var(--color-ink-muted); font-size: var(--text-xs); font-weight: 600; text-decoration: none;
}
.tabs a[aria-current='page'] { background: var(--color-surface-muted); color: var(--color-brand); }
.tabs a:hover { color: var(--color-brand); }

@media (min-width: 768px) {
  .app-header { padding-inline: max(var(--space-6), calc((100% - var(--content-max)) / 2 + var(--space-6))); }
  .tabs { position: static; display: flex; gap: var(--space-1); padding: 0; border: 0; background: none; }
  .tabs a { flex-direction: row; gap: var(--space-2); min-height: 40px; padding: 0 var(--space-3); font-size: var(--text-sm); }
}
</style>
