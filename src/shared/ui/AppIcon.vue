<script setup lang="ts">
/** Decorative stroke icons on a 24 px grid. `book` is public/icons/book.svg (Bootstrap Icons, MIT). */
export type IconName = 'book' | 'study' | 'library' | 'data' | 'settings' | 'back' | 'plus' | 'arrow' | 'upload' | 'download' | 'restore' | 'trash' | 'edit' | 'link' | 'search' | 'clear' | 'check'

defineProps<{ name: IconName }>()
</script>

<template>
  <svg
    v-if="name === 'book'"
    class="icon"
    viewBox="0 0 16 16"
    aria-hidden="true"
    focusable="false"
  ><path
    fill="currentColor"
    d="M1 2.828c.885-.37 2.154-.769 3.388-.893 1.33-.134 2.458.063 3.112.752v9.746c-.935-.53-2.12-.603-3.213-.493-1.18.12-2.37.461-3.287.811zm7.5-.141c.654-.689 1.782-.886 3.112-.752 1.234.124 2.503.523 3.388.893v9.923c-.918-.35-2.107-.692-3.287-.81-1.094-.111-2.278-.039-3.213.492zM8 1.783C7.015.936 5.587.81 4.287.94c-1.514.153-3.042.672-3.994 1.105A.5.5 0 0 0 0 2.5v11a.5.5 0 0 0 .707.455c.882-.4 2.303-.881 3.68-1.02 1.409-.142 2.59.087 3.223.877a.5.5 0 0 0 .78 0c.633-.79 1.814-1.019 3.222-.877 1.378.139 2.8.62 3.681 1.02A.5.5 0 0 0 16 13.5v-11a.5.5 0 0 0-.293-.455c-.952-.433-2.48-.952-3.994-1.105C10.413.809 8.985.936 8 1.783"
  /></svg>
  <svg
    v-else
    class="icon"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    stroke-width="1.75"
    stroke-linecap="round"
    stroke-linejoin="round"
    aria-hidden="true"
    focusable="false"
  >
    <template v-if="name === 'study'"><rect
      x="3.5"
      y="4.5"
      width="17"
      height="15"
      rx="2.5"
    /><path d="M10 9v6l5-3z" /></template>
    <template v-else-if="name === 'library'"><rect
      x="4"
      y="8"
      width="12"
      height="12"
      rx="2"
    /><path d="M8 8V6a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-2" /></template>
    <path
      v-else-if="name === 'data'"
      d="M12 3l8 4.5v9L12 21l-8-4.5v-9zM4 7.5l8 4.5 8-4.5M12 12v9"
    />
    <path
      v-else-if="name === 'settings'"
      d="M3 7h4m4 0h10M3 17h10m4 0h4M11 7a2 2 0 1 1-4 0 2 2 0 1 1 4 0m6 10a2 2 0 1 1-4 0 2 2 0 1 1 4 0"
    />
    <path
      v-else-if="name === 'back'"
      d="M15 5l-7 7 7 7"
      stroke-width="2"
    />
    <path
      v-else-if="name === 'plus'"
      d="M12 5v14M5 12h14"
      stroke-width="2"
    />
    <path
      v-else-if="name === 'arrow'"
      d="M5 12h14M13 6l6 6-6 6"
      stroke-width="2"
    />
    <path
      v-else-if="name === 'upload'"
      d="M12 15V4M7 9l5-5 5 5M4 15v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3"
    />
    <path
      v-else-if="name === 'download'"
      d="M12 4v11M7 10l5 5 5-5M4 15v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3"
    />
    <path
      v-else-if="name === 'restore'"
      d="M4 12a8 8 0 1 0 2.4-5.7M4 4v4.5h4.5"
    />
    <path
      v-else-if="name === 'edit'"
      d="M4 20l4-.8L19 8.2 15.8 5 4.8 16zM14.5 6.3l3.2 3.2"
    />
    <path
      v-else-if="name === 'link'"
      d="M10 13.5l4-4M8.5 16H7a4 4 0 0 1 0-8h3M15.5 8H17a4 4 0 0 1 0 8h-3"
    />
    <path
      v-else-if="name === 'search'"
      d="M20 20l-4.5-4.5M18 10.5a7.5 7.5 0 1 1-15 0 7.5 7.5 0 0 1 15 0z"
    />
    <path
      v-else-if="name === 'clear'"
      d="M6 6l12 12M18 6L6 18"
    />
    <path
      v-else-if="name === 'check'"
      d="M4 12l5 5L20 6"
      stroke-width="2"
    />
    <path
      v-else
      d="M4 7h16M9 7V4.5h6V7M6.5 7l1 12.5h9l1-12.5M10 11v5M14 11v5"
    />
  </svg>
</template>
