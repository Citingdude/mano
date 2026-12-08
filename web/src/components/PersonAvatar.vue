<script setup lang="ts">
import type { Person } from '@/lib/people'

defineProps<{ person: Person }>()
</script>

<template>
  <!-- Decorative: the name is always given in the surrounding label or text -->
  <span
    class="inline-flex shrink-0 items-center justify-center rounded-full leading-none font-semibold text-white"
    :style="{ backgroundColor: person.color }"
    aria-hidden="true"
    >{{ person.initial }}</span
  >
</template>
