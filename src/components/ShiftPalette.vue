<script setup lang="ts">
import { useCalendarStore } from '@/stores/calendar'

/** Selected stamp: a shift type id, 'clear', or null (no paint mode). */
const selected = defineModel<string | null>({ required: true })
const store = useCalendarStore()

function toggle(id: string) {
  selected.value = selected.value === id ? null : id
}
</script>

<template>
  <div
    class="border-t border-gray-200 bg-white px-2 pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom))]"
  >
    <p class="mb-1 text-center text-[11px] text-gray-500" aria-live="polite">
      {{ selected ? 'Tik op dagen om in te vullen' : 'Kies een shift om snel in te vullen' }}
    </p>
    <div class="flex gap-2 overflow-x-auto" role="group" aria-label="Snel invullen">
      <button
        v-for="t in store.shiftTypes"
        :key="t.id"
        type="button"
        class="flex min-w-14 flex-col items-center rounded-lg border-2 px-2 py-1 transition"
        :class="selected === t.id ? 'border-gray-900 scale-105' : 'border-transparent'"
        :style="{ backgroundColor: t.bg, color: t.fg }"
        :aria-pressed="selected === t.id"
        @click="toggle(t.id)"
      >
        <span class="text-base font-bold" aria-hidden="true">{{ t.code }}</span>
        <span class="text-[10px]">{{ t.label }}</span>
      </button>
      <button
        type="button"
        class="flex min-w-14 flex-col items-center rounded-lg border-2 bg-gray-100 px-2 py-1 text-gray-700 transition"
        :class="selected === 'clear' ? 'border-gray-900 scale-105' : 'border-transparent'"
        :aria-pressed="selected === 'clear'"
        @click="toggle('clear')"
      >
        <span class="text-base font-bold" aria-hidden="true">✕</span>
        <span class="text-[10px]">Wissen</span>
      </button>
    </div>
  </div>
</template>
