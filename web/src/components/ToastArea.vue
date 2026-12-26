<script setup lang="ts">
/**
 * Where banners (UndoToast) appear: at the top, clear of the thumb-zone controls. Give it
 * one at most, with a `key` when a new one should replace the old.
 */
</script>

<template>
  <div
    class="toast-area pointer-events-none fixed inset-x-0 top-[max(0.5rem,env(safe-area-inset-top))] z-30 grid justify-items-center px-3"
    aria-live="polite"
  >
    <Transition name="toast">
      <slot />
    </Transition>
  </div>
</template>

<!-- Not scoped: the banner comes from the slot, so scoped styles wouldn't reach it -->
<style>
/* One grid cell for all: a banner replacing another overlaps it while they swap, instead
   of both squeezing in side by side */
.toast-area > * {
  grid-area: 1 / 1;
}
/* Drops in from the top with a little overshoot, slides back up to leave */
.toast-enter-active {
  transition:
    opacity 0.2s ease-out,
    translate 0.4s cubic-bezier(0.34, 1.3, 0.64, 1);
}
.toast-leave-active {
  transition:
    opacity 0.18s ease-in,
    translate 0.2s ease-in;
}
.toast-enter-from,
.toast-leave-to {
  opacity: 0;
  @media (prefers-reduced-motion: no-preference) {
    translate: 0 -120%;
  }
}
/* Swiped away: the swipe already carried it off; just fade what's left */
.toast-leave-active[data-swiped] {
  transition: opacity 0.16s ease-in;
}
</style>
