<script setup lang="ts">
import { computed, onBeforeUnmount, watch } from 'vue'
import { useCalendarStore } from '@/stores/calendar'
import { shiftName } from '@/lib/shifts'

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
</script>

<template>
  <div
    v-if="!active"
    class="border-t border-gray-200 bg-white px-3 pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom))]"
  >
    <button
      type="button"
      class="flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-gray-100 font-semibold text-gray-800 active:bg-gray-200"
      @click="active = true"
    >
      <span class="flex gap-0.5" aria-hidden="true">
        <span
          v-for="t in store.shiftTypes.slice(0, 3)"
          :key="t.id"
          class="size-3 rounded-sm"
          :style="{ backgroundColor: t.bg }"
        />
      </span>
      Shifts invullen
    </button>
  </div>

  <div
    v-else
    class="bg-gray-900 px-3 pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] text-white"
    role="group"
    aria-label="Shifts invullen"
  >
    <div class="mb-2 flex items-center gap-2">
      <p
        :key="props.nudge"
        class="flex-1 text-sm"
        :class="props.nudge && !stamp ? 'nudge text-amber-300' : ''"
        aria-live="polite"
      >
        <template v-if="stamp === 'clear'">Tik op dagen om de shift te <b>wissen</b></template>
        <template v-else-if="current">
          Tik op dagen voor <b>{{ current.code }} {{ shiftName(current) }}</b>
          <span class="text-gray-400">&nbsp;· nog eens tikken wist</span>
        </template>
        <template v-else>Kies eerst een shift, tik dan op dagen</template>
      </p>
      <button
        type="button"
        class="min-h-11 shrink-0 rounded-lg bg-white px-4 font-semibold text-gray-900"
        @click="active = false"
      >
        Klaar
      </button>
    </div>
    <div class="-mx-3 flex gap-3 overflow-x-auto px-3 pt-3 pb-1.5">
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
        <span class="text-lg leading-none font-bold">{{ t.code }}</span>
        <span class="text-xs">{{ t.label }}</span>
        <span v-if="t.hours" class="text-[10px] leading-none opacity-80">{{ t.hours }}</span>
      </button>
      <button
        type="button"
        class="chip bg-gray-700 text-white"
        :class="stamp === 'clear' ? 'on' : stamp ? 'off' : ''"
        :aria-pressed="stamp === 'clear'"
        @click="stamp = stamp === 'clear' ? null : 'clear'"
      >
        <span class="text-lg leading-none font-bold" aria-hidden="true">✕</span>
        <span class="text-xs">Wissen</span>
      </button>
    </div>
  </div>
</template>

<style scoped>
.chip {
  position: relative;
  display: flex;
  min-width: 3.75rem;
  min-height: 3.5rem;
  flex-shrink: 0;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 0.125rem;
  border-radius: 0.75rem;
  padding: 0.25rem 0.5rem;
  transition:
    opacity 0.15s,
    scale 0.15s;
}
.chip.off {
  opacity: 0.45;
}
.chip.on {
  outline: 3px solid white;
  outline-offset: 2px;
}
.chip.on::after {
  content: '✓';
  position: absolute;
  top: -0.4rem;
  right: -0.4rem;
  display: grid;
  place-items: center;
  width: 1.25rem;
  height: 1.25rem;
  border-radius: 9999px;
  background: white;
  color: var(--color-gray-900);
  font-size: 0.75rem;
  font-weight: 700;
}

@media (prefers-reduced-motion: no-preference) {
  .nudge {
    animation: nudge 0.4s ease-in-out;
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
