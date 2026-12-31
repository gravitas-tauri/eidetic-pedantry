<script setup lang="ts">
import type { presentQuestion } from '../core/selection/presentation'

defineProps<{ question: NonNullable<ReturnType<typeof presentQuestion>>, revealed?: boolean, preview?: boolean }>()
const emit = defineEmits<{ answer: [element: HTMLElement | undefined] }>()
function setAnswer(element: unknown) {
  emit('answer', element instanceof HTMLElement ? element : undefined)
}
</script>

<template>
  <p
    class="face-label"
    :lang="question.target"
  >
    {{ question.heading }}
  </p>
  <div class="face">
    <p
      v-if="revealed"
      :ref="setAnswer"
      tabindex="-1"
      class="answer"
      :lang="question.answer.code"
    >
      {{ question.answer.text }}
    </p>
    <p
      :id="preview ? undefined : 'study-prompt'"
      class="prompt"
      :class="{ reminder: revealed }"
      :lang="question.prompt.code"
    >
      {{ question.prompt.text }}
    </p>
    <small
      v-if="question.meaning"
      class="cue"
      :lang="question.base"
    >{{ question.meaning }}</small>
    <small
      v-for="line in question.lines"
      :key="line"
      class="cue"
      :lang="question.target"
    >{{ line }}</small>
    <small
      v-if="revealed && question.detail"
      class="detail"
      :lang="question.target"
    >{{ question.detail }}</small>
  </div>
  <p
    v-if="revealed && question.context"
    class="context"
  >
    {{ question.context }}
  </p>
</template>

<style scoped>
.face-label {
  color: var(--color-ink-muted); font-size: var(--text-xs); font-weight: 600;
  letter-spacing: 0.08em; text-transform: uppercase;
}
.face { flex: 1; display: flex; flex-direction: column; justify-content: center; align-items: center; gap: var(--space-2); text-align: center; }
.face > * { margin: 0; }
.prompt { font-size: var(--text-card); line-height: 1.15; letter-spacing: -0.02em; overflow-wrap: anywhere; }
.cue, .detail {
  font-size: var(--text-lg); color: var(--color-ink-muted); font-weight:400;
}
.prompt,.answer { font-weight:600; }
.answer { outline-offset:6px; border-radius:4px; font-size: var(--text-card); line-height: 1.15; letter-spacing: -0.02em; overflow-wrap: anywhere; }
.context { padding-top: var(--space-3); border-top: 1px solid var(--color-line); font-size: var(--text-sm); color: var(--color-ink-muted); }
.reminder { font-size: var(--text-lg); font-style: italic; overflow-wrap: anywhere; }
</style>
