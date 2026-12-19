<script setup lang="ts">
import { computed, ref } from 'vue'
import { useCalendarStore } from '@/stores/calendar'
import { shiftName } from '@/lib/shifts'
import { prefersReducedMotion } from '@/lib/swipe'
import BottomSheet from './BottomSheet.vue'

/** Picks the shift for one day; closes right after one is picked */
const props = defineProps<{ date: string }>()
const emit = defineEmits<{
  close: []
  /** "Geen shift" removed this shift type from the day (for undo) */
  cleared: [typeId: string]
}>()
const store = useCalendarStore()
const sheet = ref<InstanceType<typeof BottomSheet>>()

const current = computed(() => store.shifts[props.date] ?? null)
const dayLabel = new Date(`${props.date}T00:00:00`).toLocaleDateString('nl-BE', {
  weekday: 'long',
  day: 'numeric',
  month: 'long',
})

/** The tile just tapped: it pops while the ring moves onto it */
const picked = ref<string | null>(null)
let closing = false

/**
 * Applies the choice at once (the day behind the sheet already changes colour), then
 * lets the selection land before the sheet slides away. Further taps are ignored.
 */
function pick(id: string | null) {
  if (closing) return
  closing = true
  picked.value = id
  const previous = current.value
  store.setShift(props.date, id)
  if (!id && previous) emit('cleared', previous)
  setTimeout(() => sheet.value?.close(), prefersReducedMotion() ? 0 : 260)
}
</script>

<template>
  <BottomSheet ref="sheet" title="Shift" @close="emit('close')">
    <template #subtitle>
      <p class="text-sm text-secondary first-letter:uppercase">{{ dayLabel }}</p>
    </template>

    <div class="grid grid-cols-3 gap-2" role="group" aria-label="Shift">
      <button
        v-for="(t, i) in store.shiftTypes"
        :key="t.id"
        type="button"
        class="tile relative flex min-h-16 flex-col items-center justify-center rounded-2xl px-1 py-1.5 text-center leading-tight"
        :class="[current === t.id && 'on', picked === t.id && 'picked']"
        :style="{ backgroundColor: t.bg, color: t.fg, '--i': i }"
        :aria-label="shiftName(t)"
        :aria-pressed="current === t.id"
        @click="pick(t.id)"
      >
        <span class="font-bold">{{ t.code }}</span>
        <span class="max-w-full truncate text-xs">{{ t.label }}</span>
        <span v-if="t.hours" class="text-[11px] opacity-80">{{ t.hours }}</span>
      </button>
    </div>

    <button
      v-if="current"
      type="button"
      class="mt-3 min-h-12 w-full rounded-full bg-white font-semibold text-danger active:bg-red-50"
      @click="pick(null)"
    >
      Geen shift
    </button>
  </BottomSheet>
</template>

<style scoped>
/*
 * The chosen tile: a dark ring and a ✓ in the corner, as in the fill bar. Both are always
 * there and only fade and scale (compositor-only), so a new pick hands the selection over
 * smoothly instead of jumping.
 */
.tile::before {
  content: '';
  position: absolute;
  inset: 0;
  border-radius: inherit;
  box-shadow: inset 0 0 0 2px var(--color-black);
  opacity: 0;
  scale: 1.08;
  pointer-events: none;
  transition:
    opacity 0.15s ease-out,
    scale 0.22s cubic-bezier(0.2, 0.8, 0.2, 1);
}
.tile::after {
  content: '✓';
  position: absolute;
  top: 0.25rem;
  right: 0.5rem;
  font-size: 0.75rem;
  font-weight: 700;
  opacity: 0;
  scale: 0.5;
  pointer-events: none;
  transition:
    opacity 0.15s ease-out,
    scale 0.22s cubic-bezier(0.34, 1.5, 0.64, 1);
}
.tile.on::before,
.tile.on::after {
  opacity: 1;
  scale: 1;
}

@media (prefers-reduced-motion: no-preference) {
  /* Opening: the tiles settle in quickly, one after another, as the sheet rises */
  .tile {
    animation: tile-in 0.32s cubic-bezier(0.2, 0.8, 0.2, 1) both;
    animation-delay: calc(60ms + var(--i) * 18ms);
  }
  /* Just picked: a small pop as the choice lands */
  .tile.picked {
    animation: tile-pop 0.26s cubic-bezier(0.34, 1.5, 0.64, 1);
  }
}
@media (prefers-reduced-motion: reduce) {
  .tile::before,
  .tile::after {
    scale: 1;
  }
}
@keyframes tile-in {
  from {
    opacity: 0;
    translate: 0 0.5rem;
    scale: 0.96;
  }
}
@keyframes tile-pop {
  40% {
    scale: 1.05;
  }
}
</style>
