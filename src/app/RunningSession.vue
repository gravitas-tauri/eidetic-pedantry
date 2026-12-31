<script setup lang="ts">
import { inject, ref } from 'vue'
import type { Card, Grade } from '../core/model'
import type { presentQuestion } from '../core/selection/presentation'
import CardFace from './CardFace.vue'
import { headerActionTarget, pageHeaderKey } from '../shared/ui/pageHeader'

defineProps<{
  current: Card, sides: NonNullable<ReturnType<typeof presentQuestion>>, index: number, total: number,
  revealed: boolean, revealedHeight: number, saving: boolean, hiding: boolean, saveError: string, needsReview: boolean
}>()
const emit = defineEmits<{ end: [], flip: [], edit: [], grade: [value: Grade], hide: [action: 'bury' | 'suspend', event: Event] }>()
const pageHeader = inject(pageHeaderKey, null)
const answer = ref<HTMLElement>()
const revealButton = ref<HTMLButtonElement | null>(null)
const flashcard = ref<HTMLElement | null>(null)
const grades = ref<HTMLElement | null>(null)
function handleFlipKey(event: KeyboardEvent) {
  if (!['Enter', ' '].includes(event.key)) return
  // Focus can move to the native button while the key is still held.
  if (!event.repeat && event.target !== answer.value) return
  event.preventDefault()
  if (!event.repeat) revealButton.value?.click()
}
defineExpose({ answer, revealButton, flashcard, grades })
</script>

<template>
  <div class="session">
    <p v-if="!pageHeader">
      Card {{ index + 1 }} of {{ total }}
    </p>
    <Teleport
      defer
      :to="headerActionTarget"
      :disabled="!pageHeader"
    >
      <button
        type="button"
        class="end-session"
        title="End session"
        :disabled="saving"
        @click="emit('end')"
      >
        <svg
          aria-hidden="true"
          width="24"
          height="24"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          stroke-width="2"
          stroke-linecap="round"
        >
          <path d="M6 6l12 12M18 6 6 18" />
        </svg>
        <span class="visually-hidden">End session</span>
      </button>
    </Teleport>
    <article
      ref="flashcard"
      @keydown="handleFlipKey"
      class="flashcard"
      :class="{ revealed }"
      :style="revealedHeight ? { minHeight: `${revealedHeight}px` } : undefined"
      :data-card-type="current.type"
      :aria-label="revealed ? 'Answer' : 'Prompt'"
    >
      <CardFace
        :question="sides"
        :revealed="revealed"
        @answer="answer = $event"
      />
      <button
        ref="revealButton"
        type="button"
        class="reveal-card"
        :aria-describedby="revealed ? undefined : 'study-prompt'"
        :disabled="saving"
        @click="emit('flip')"
      >
        {{ revealed ? 'Show prompt' : 'Reveal answer' }}
      </button>
    </article>
    <button
      v-if="sides.conflict || needsReview"
      type="button"
      class="review-action"
      :class="{ reserved: !revealed }"
      :disabled="saving || !revealed"
      @click="emit('edit')"
    >
      Grammar needs review
    </button>
    <div
      class="grading"
      :inert="!revealed"
    >
      <p id="grade-question">
        How well did you remember?
      </p>
      <div
        ref="grades"
        class="grades"
        role="group"
        aria-labelledby="grade-question"
      >
        <button
          v-for="value in (['again', 'hard', 'good', 'easy'] as const)"
          :key="value"
          type="button"
          :data-grade="value"
          :disabled="saving || !revealed"
          @click="emit('grade', value)"
        >
          {{ value.charAt(0).toUpperCase() + value.slice(1) }}
        </button>
      </div>
      <p
        v-if="saving && !hiding"
        role="status"
      >
        Saving review…
      </p>
    </div>
    <footer
      class="card-actions"
      aria-label="Study actions"
    >
      <button
        type="button"
        :disabled="saving"
        @click="emit('edit')"
      >
        Edit note
      </button>
      <button
        type="button"
        :disabled="saving"
        @click="emit('hide', 'bury', $event)"
      >
        Bury for today
      </button>
      <button
        type="button"
        :disabled="saving"
        @click="emit('hide', 'suspend', $event)"
      >
        Suspend
      </button>
      <slot />
    </footer>
    <p
      v-if="hiding"
      role="status"
    >
      Saving…
    </p>
    <p
      v-if="saveError"
      role="alert"
      class="error"
    >
      {{ saveError }}
    </p>
  </div>
</template>

<style scoped>
.end-session {
  width: 44px; min-height: 44px; padding: 0; display: grid; place-items: center;
  background: transparent; border: 0; color: var(--color-ink);
}
.end-session:hover { background: var(--color-surface-muted); }
/* Reserve the space below the card for grades without overlaying long answers. */
.session:has(.card-actions) {
  --page-top: var(--space-4);
  min-height: calc(100dvh - var(--header-height) - var(--page-top) - var(--space-6)
    - env(safe-area-inset-top) - env(safe-area-inset-bottom));
}
@media (min-width: 768px) {
  .session:has(.card-actions) { --page-top: var(--space-6); }
}
.session .card-actions {
  margin-top: auto; padding-top: var(--space-2); border-top: 1px solid var(--color-line);
  display: grid; grid-template-columns: 1fr 1.4fr 1fr 1fr; align-items: center;
  color: var(--color-ink-muted); font-size: 0.8125rem; text-align: center;
}
.card-actions :slotted(.filter-save) { padding: 0; min-width: 0; }
.card-actions :deep(button) {
  width: 100%; min-height: 44px; padding: var(--space-1); border: 0;
  background: transparent; color: inherit; font-size: inherit; font-weight: 500;
}
.card-actions :deep(button:hover) { background: var(--color-surface-muted); }
@media (max-width: 23rem) {
  .session .card-actions { grid-template-columns: 1fr 1fr; }
}
.error { color: var(--color-danger); font-weight: 600; }
.session { display: flex; flex-direction: column; gap: var(--space-3); }
.session > * { margin: 0; }
.flashcard {
  position: relative; box-sizing: border-box; display: flex; flex-direction: column; min-height: min(56dvh, 460px);
  padding: var(--space-5);
  background: var(--color-surface); border: 1px solid var(--color-line); border-radius: var(--radius-lg);
}
.flashcard { padding-bottom: calc(var(--space-5) * 2 + 1.2em); }
.flashcard.revealed { background: var(--color-surface-muted); }
.reveal-card { position: absolute; inset: 0; width: 100%; height: 100%; display: flex; align-items: flex-end; justify-content: center; padding: var(--space-5); border: 0; border-radius: inherit; background: transparent; color: var(--color-ink-muted); }
.reveal-card:focus-visible { outline: 3px solid var(--color-brand); outline-offset: 3px; }
.review-action { align-self: center; color: var(--color-ink-muted); background: transparent; border: 0; }
.reserved { visibility: hidden; }
.grading { display: flex; flex-direction: column; gap: var(--space-2); }
.grading > * { margin: 0; }
.grading > p:first-child { font-weight: 600; }
.grades { display: grid; grid-template-columns: repeat(4, 1fr); gap: var(--space-2); }
.grades button { padding: 0; }
[data-grade="again"] { background: var(--color-danger-soft); border-color: var(--color-danger-soft); color: var(--color-danger); }
[data-grade="hard"] { background: var(--color-caution-soft); border-color: var(--color-caution-soft); color: var(--color-caution); }
[data-grade="good"] { background: var(--color-brand); border-color: var(--color-brand); color: var(--color-on-brand); }
[data-grade="easy"] { background: var(--color-accent); border-color: var(--color-accent); }
</style>
