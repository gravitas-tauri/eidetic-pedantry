<script setup lang="ts">
import type { Language, LanguagePair } from '../core/model'

defineProps<{ languages: readonly Language[] }>()
const pair = defineModel<LanguagePair>({ required: true })
const roles = [
  { key: 'targetLanguageCode', label: 'Target language' },
  { key: 'baseLanguageCode', label: 'Base language' },
] as const
</script>

<template>
  <label
    v-for="role in roles"
    :key="role.key"
  >
    {{ role.label }}
    <select
      :value="pair[role.key]"
      required
      @change="pair = { ...pair, [role.key]: ($event.target as HTMLSelectElement).value }"
    >
      <option value="">Choose a language</option>
      <option
        v-for="language in languages"
        :key="language.code"
        :value="language.code"
      >{{ language.name }}</option>
    </select>
  </label>
</template>
