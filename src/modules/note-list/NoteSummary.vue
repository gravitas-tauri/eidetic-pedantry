<script setup lang="ts">
import type { Deck, Note } from '../../core/model'
import AppIcon from '../../shared/ui/AppIcon.vue'

defineProps<{
  note: Note
  deck?: Deck
  count: number
  linked?: { lemma: string, details: string }
  conflict?: boolean
}>()
</script>

<template>
  <div class="note-text">
    <p
      class="note-target-text"
      :lang="deck?.targetLanguageCode"
    >
      {{ note.targetText }}
    </p>
    <p class="muted note-meta">
      <span :lang="deck?.baseLanguageCode">{{ note.meaning }}</span>
    </p>
    <p class="muted note-lexeme">
      <template v-if="linked">
        <span
          role="img"
          aria-label="Linked word"
        ><AppIcon
          class="linked-word-icon"
          name="link"
        /></span>
        <span :lang="deck?.targetLanguageCode">{{ linked.lemma }}</span>{{ linked.details }} ·
      </template>
      {{ count === 1 ? '1 card' : count + ' cards' }}
    </p>
    <p
      v-if="conflict"
      class="grammar-warning"
    >
      Check grammar
    </p>
  </div>
</template>

<style scoped>
.note-text { flex: 1; min-width: 0; }
.note-text > p + p { margin: 0; }
.note-target-text { font-size: var(--text-lg); line-height: 1.25; overflow-wrap: anywhere; }
.note-meta, .note-lexeme { overflow-wrap: anywhere; }
.linked-word-icon { vertical-align: middle; }
.grammar-warning { font-size: var(--text-sm); color: var(--color-caution); }
</style>
