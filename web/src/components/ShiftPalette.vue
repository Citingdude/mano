<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue'
import { useCalendarStore } from '@/stores/calendar'
import { shiftName } from '@/lib/shifts'
import { prefersReducedMotion } from '@/lib/swipe'

/**
 * Quick fill: an explicit mode. Outside it, tapping a day only selects it. Inside it, the
 * bar turns dark and says what a tap will do, until "Klaar".
 */
const active = defineModel<boolean>('active', { required: true })
/** Selected stamp: a shift type id, 'clear', or null (none chosen yet) */
const stamp = defineModel<string | null>('stamp', { required: true })
/** Bumped when a day was tapped without a stamp, to draw attention to the hint */
const props = defineProps<{ nudge: number }>()
const store = useCalendarStore()

const current = computed(() => store.shiftTypes.find((t) => t.id === stamp.value))

function onKeydown(e: KeyboardEvent) {
  if (e.key === 'Escape' && !e.defaultPrevented) active.value = false
}
watch(
  active,
  (on) => {
    if (on) window.addEventListener('keydown', onKeydown)
    else window.removeEventListener('keydown', onKeydown)
  },
  { immediate: true },
)
onBeforeUnmount(() => window.removeEventListener('keydown', onKeydown))

/** A chosen chip that sits half off-screen scrolls fully into view */
const row = ref<HTMLElement>()
watch(stamp, async (id) => {
  if (!id) return
  await nextTick()
  row.value?.querySelector('.chip.on')?.scrollIntoView({
    behavior: prefersReducedMotion() ? 'instant' : 'smooth',
    block: 'nearest',
    inline: 'nearest',
  })
})
</script>

<template>
  <!-- Plain bar: two floating pills, like the iOS Calendar toolbar. The left one comes from the parent. -->
  <div
    v-if="!active"
    class="flex items-center justify-between gap-2 px-3 pt-2 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:px-4"
  >
    <slot />
    <button
      type="button"
      class="glass flex min-h-11 items-center gap-2 rounded-full pr-5 pl-3.5 font-semibold"
      @click="active = true"
    >
      <span class="grid grid-cols-2 gap-0.5" aria-hidden="true">
        <span
          v-for="t in store.shiftTypes.slice(0, 4)"
          :key="t.id"
          class="size-2 rounded-[3px]"
          :style="{ backgroundColor: t.fg }"
        />
      </span>
      Shifts invullen
    </button>
  </div>

  <div v-else class="px-2 pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom))]">
    <div
      class="panel glass rounded-[1.75rem] px-3 pt-2.5 pb-2"
      role="group"
      aria-label="Shifts invullen"
    >
      <div class="mb-1.5 flex items-center gap-2">
        <p
          :key="props.nudge"
          class="flex-1 pl-1 text-sm text-secondary [&_b]:font-semibold [&_b]:text-black"
          :class="props.nudge && !stamp ? 'nudge text-amber-700' : ''"
          aria-live="polite"
        >
          <template v-if="stamp === 'clear'">Tik op dagen om de shift te <b>wissen</b></template>
          <template v-else-if="current">
            Tik op dagen voor <b>{{ current.code }} {{ shiftName(current) }}</b>
            <span class="opacity-70">&nbsp;· nog eens tikken wist</span>
          </template>
          <template v-else>Kies eerst een shift, tik dan op dagen</template>
        </p>
        <button
          type="button"
          class="min-h-9 shrink-0 rounded-full bg-black px-4 text-sm font-semibold text-white"
          @click="active = false"
        >
          Klaar
        </button>
      </div>
      <!-- The same tiles as the Shift sheet, in one scrolling row -->
      <div ref="row" class="row -mx-3 flex scroll-px-3 gap-2 overflow-x-auto px-3 py-1">
        <button
          v-for="t in store.shiftTypes"
          :key="t.id"
          type="button"
          class="chip"
          :class="stamp === t.id ? 'on' : stamp ? 'off' : ''"
          :style="{ backgroundColor: t.bg, color: t.fg }"
          :aria-label="shiftName(t)"
          :aria-pressed="stamp === t.id"
          @click="stamp = stamp === t.id ? null : t.id"
        >
          <span class="font-bold">{{ t.code }}</span>
          <span class="max-w-full truncate text-xs">{{ t.label }}</span>
          <span v-if="t.hours" class="text-[11px] opacity-80">{{ t.hours }}</span>
        </button>
        <button
          type="button"
          class="chip border-2 border-dashed border-danger/40 bg-white/60 text-danger"
          :style="{ '--i': store.shiftTypes.length }"
          :class="stamp === 'clear' ? 'on' : stamp ? 'off' : ''"
          :aria-pressed="stamp === 'clear'"
          @click="stamp = stamp === 'clear' ? null : 'clear'"
        >
          <span class="font-bold" aria-hidden="true">✕</span>
          <span class="text-xs">Wissen</span>
        </button>
      </div>
    </div>
  </div>
</template>

<style scoped>
/* Sized like the tiles in the Shift sheet; a fixed width keeps the row even */
.chip {
  position: relative;
  display: flex;
  width: 5.5rem;
  min-height: 3.5rem;
  flex-shrink: 0;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  border-radius: 0.875rem;
  padding: 0.25rem;
  line-height: 1.25;
  text-align: center;
  transition:
    opacity 0.2s cubic-bezier(0.2, 0.8, 0.2, 1),
    scale 0.12s ease-out;
}
.row {
  scrollbar-width: none;
}
/* Once a shift is chosen, the others step back */
.chip.off {
  opacity: 0.45;
}

/*
 * The chosen tile, marked as in the Shift sheet: a dark border and a ✓ in the corner.
 * Here the border closes in onto the tile and the ✓ pops in. Both are always there and
 * only fade and scale (compositor-only), so picking another tile hands the selection
 * over smoothly, even when tapped in quick succession.
 */
.chip::before {
  content: '';
  position: absolute;
  inset: 0;
  border-radius: inherit;
  box-shadow: inset 0 0 0 2px var(--color-gray-900);
  opacity: 0;
  scale: 1.08;
  pointer-events: none;
  transition:
    opacity 0.15s ease-out,
    scale 0.2s cubic-bezier(0.2, 0.8, 0.2, 1);
}
/* The dashed Wissen tile: the border sits over its own dashed one */
.chip.border-2::before {
  inset: -2px;
}
.chip::after {
  content: '✓';
  position: absolute;
  top: 0.125rem;
  right: 0.25rem;
  font-size: 0.75rem;
  font-weight: 700;
  opacity: 0;
  scale: 0.5;
  pointer-events: none;
  transition:
    opacity 0.15s ease-out,
    scale 0.2s cubic-bezier(0.2, 0.8, 0.2, 1);
}
.chip.on::before,
.chip.on::after {
  opacity: 1;
  scale: 1;
}
/* Reduced motion: the ring and ✓ only fade */
@media (prefers-reduced-motion: reduce) {
  .chip::before,
  .chip::after {
    scale: 1;
  }
}

@media (prefers-reduced-motion: no-preference) {
  /* Opening: the card rises out of the "Shifts invullen" pill (bottom right), then
     the tiles cascade in from the right, the way the row scrolls */
  .panel {
    transform-origin: 85% 100%;
    animation: panel-in 0.42s cubic-bezier(0.32, 1.25, 0.6, 1) both;
  }
  .chip {
    animation: chip-in 0.36s cubic-bezier(0.2, 0.8, 0.2, 1) both;
    animation-delay: calc(80ms + min(var(--i), 6) * 30ms);
  }
  .nudge {
    animation: nudge 0.4s ease-in-out;
  }
}
@keyframes panel-in {
  from {
    opacity: 0;
    scale: 0.75 0.6;
    translate: 0 1rem;
  }
  40% {
    opacity: 1;
  }
}
@keyframes chip-in {
  from {
    opacity: 0;
    translate: 1.5rem 0;
    scale: 0.9;
  }
}
@keyframes nudge {
  25% {
    translate: -4px 0;
  }
  75% {
    translate: 4px 0;
  }
}
</style>
