<script setup lang="ts">
/**
 * The top of a part of the app, like an iOS navigation bar: its own buttons, and a large
 * title. What you can do in a part goes here; the tab bar only switches between parts.
 *
 * With `start` buttons the title gets a line below them on phones, and sits between them on
 * wider screens. Without, it takes their place.
 */
defineSlots<{ default(): unknown; start?(): unknown; end?(): unknown }>()
</script>

<template>
  <header class="px-3 pt-[max(0.5rem,env(safe-area-inset-top))] pb-2 sm:px-4">
    <div
      class="grid grid-cols-[1fr_auto] items-center gap-x-2 gap-y-1.5"
      :class="$slots.start && 'sm:grid-cols-[1fr_auto_1fr]'"
    >
      <div v-if="$slots.start" class="flex justify-self-start"><slot name="start" /></div>
      <h1
        class="px-1 text-[1.75rem] leading-tight font-bold tracking-tight"
        :class="
          $slots.start &&
          'col-span-2 row-start-2 sm:col-span-1 sm:col-start-2 sm:row-start-1 sm:text-lg'
        "
        aria-live="polite"
      >
        <slot />
      </h1>
      <div
        class="flex items-center gap-2 justify-self-end"
        :class="$slots.start && 'sm:col-start-3 sm:row-start-1'"
      >
        <slot name="end" />
      </div>
    </div>
  </header>
</template>
