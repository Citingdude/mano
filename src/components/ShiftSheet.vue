<script setup lang="ts">
import { computed, ref } from 'vue'
import { useCalendarStore } from '@/stores/calendar'
import { shiftName } from '@/lib/shifts'
import BottomSheet from './BottomSheet.vue'

/** Picks the shift for one day; closes as soon as one is picked */
const props = defineProps<{ date: string }>()
const emit = defineEmits<{ close: [] }>()
const store = useCalendarStore()
const sheet = ref<InstanceType<typeof BottomSheet>>()

const current = computed(() => store.shifts[props.date] ?? null)
const dayLabel = new Date(`${props.date}T00:00:00`).toLocaleDateString('nl-BE', {
  weekday: 'long',
  day: 'numeric',
  month: 'long',
})

function pick(id: string | null) {
  store.setShift(props.date, id)
  sheet.value?.close()
}
</script>

<template>
  <BottomSheet ref="sheet" title="Shift" @close="emit('close')">
    <template #subtitle>
      <p class="text-sm text-gray-500 first-letter:uppercase">{{ dayLabel }}</p>
    </template>

    <div class="grid grid-cols-3 gap-2 pt-1" role="group" aria-label="Shift">
      <button
        v-for="t in store.shiftTypes"
        :key="t.id"
        type="button"
        class="relative flex min-h-14 flex-col items-center justify-center rounded-lg border-2 px-1 py-1 text-center leading-tight"
        :class="current === t.id ? 'border-gray-900' : 'border-transparent'"
        :style="{ backgroundColor: t.bg, color: t.fg }"
        :aria-label="shiftName(t)"
        :aria-pressed="current === t.id"
        @click="pick(t.id)"
      >
        <span
          v-if="current === t.id"
          class="absolute top-0.5 right-1 text-xs font-bold"
          aria-hidden="true"
          >✓</span
        >
        <span class="font-bold">{{ t.code }}</span>
        <span class="max-w-full truncate text-xs">{{ t.label }}</span>
        <span v-if="t.hours" class="text-[11px] opacity-80">{{ t.hours }}</span>
      </button>
    </div>

    <button
      v-if="current"
      type="button"
      class="mt-3 min-h-11 w-full rounded-lg font-semibold text-red-700 active:bg-red-50"
      @click="pick(null)"
    >
      Geen shift
    </button>
  </BottomSheet>
</template>
