<script setup lang="ts">
/** SF Symbols-like line icons, drawn on a 24×24 grid; sized by the class given */
defineProps<{
  name:
    | 'chevron-left'
    | 'chevron-right'
    | 'plus'
    | 'ellipsis'
    | 'xmark'
    | 'calendar'
    | 'swatch'
    | 'trash'
    | 'exclamation'
    | 'refresh'
    | 'calendar-fill'
    | 'checklist'
    | 'checklist-fill'
    | 'check'
    | 'bell'
}>()
</script>

<template>
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    stroke-width="2"
    stroke-linecap="round"
    stroke-linejoin="round"
    aria-hidden="true"
  >
    <path v-if="name === 'chevron-left'" d="M15 5l-7 7 7 7" />
    <path v-else-if="name === 'chevron-right'" d="M9 5l7 7-7 7" />
    <path v-else-if="name === 'plus'" d="M12 5v14M5 12h14" />
    <path v-else-if="name === 'xmark'" d="M7 7l10 10M17 7L7 17" />
    <g v-else-if="name === 'ellipsis'" fill="currentColor" stroke="none">
      <circle cx="5.5" cy="12" r="1.75" />
      <circle cx="12" cy="12" r="1.75" />
      <circle cx="18.5" cy="12" r="1.75" />
    </g>
    <g v-else-if="name === 'calendar'">
      <rect x="3.5" y="5" width="17" height="15" rx="3" />
      <path d="M3.5 10h17M8 3v4M16 3v4" />
    </g>
    <g v-else-if="name === 'calendar-fill'">
      <path d="M8 3v4M16 3v4" />
      <path
        d="M6.5 5h11a3 3 0 0 1 3 3v.75h-17V8a3 3 0 0 1 3-3ZM3.5 11.25h17V17a3 3 0 0 1-3 3h-11a3 3 0 0 1-3-3Z"
        fill="currentColor"
        stroke-width="1"
      />
    </g>
    <path
      v-else-if="name === 'checklist-fill'"
      d="M3.5 6.5l1.75 1.75L8.5 5M3.5 16.5l1.75 1.75L8.5 15M12.5 7H20.5M12.5 17H20.5"
      stroke-width="3"
    />
    <g v-else-if="name === 'trash'">
      <path d="M4 7h16M10 3.5h4M6 7l1 12a2 2 0 0 0 2 1.8h6a2 2 0 0 0 2-1.8L18 7M10 11v6M14 11v6" />
    </g>
    <g v-else-if="name === 'exclamation'">
      <circle cx="12" cy="12" r="8.5" />
      <path d="M12 7.5v5.5M12 16.5v.01" />
    </g>
    <path v-else-if="name === 'refresh'" d="M19.5 12a7.5 7.5 0 1 1-2.2-5.3M19.5 4.5v4h-4" />
    <path v-else-if="name === 'check'" d="M5 12.5l4.5 4.5L19 7.5" />
    <path
      v-else-if="name === 'checklist'"
      d="M3.5 6.5l1.75 1.75L8.5 5M3.5 16.5l1.75 1.75L8.5 15M12.5 7H20.5M12.5 17H20.5"
    />
    <path
      v-else-if="name === 'bell'"
      d="M6 10a6 6 0 0 1 12 0c0 5 2 6.5 2 6.5H4S6 15 6 10M10 20a2.2 2.2 0 0 0 4 0"
    />
    <g v-else-if="name === 'swatch'">
      <rect x="3.5" y="3.5" width="7" height="7" rx="2" />
      <rect x="13.5" y="3.5" width="7" height="7" rx="2" />
      <rect x="3.5" y="13.5" width="7" height="7" rx="2" />
      <rect x="13.5" y="13.5" width="7" height="7" rx="2" />
    </g>
  </svg>
</template>
