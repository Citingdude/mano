<script setup lang="ts">
import type { Person } from '@/lib/people'

defineProps<{ person: Person }>()
</script>

<template>
  <span
    class="inline-flex shrink-0 items-center justify-center rounded-full leading-none font-semibold"
    :style="{ backgroundColor: person.color, color: person.fg }"
    aria-hidden="true"
    >{{ person.initial }}</span
  >
</template>
