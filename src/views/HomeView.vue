<script setup lang="ts">
import { computed, ref } from 'vue'
import MonthGrid from '@/components/MonthGrid.vue'
import ShiftPalette from '@/components/ShiftPalette.vue'
import DaySheet from '@/components/DaySheet.vue'
import DataMenu from '@/components/DataMenu.vue'
import { useCalendarStore } from '@/stores/calendar'

const store = useCalendarStore()
const now = new Date()
const month = ref(new Date(now.getFullYear(), now.getMonth(), 1))
const stamp = ref<string | null>(null)
const openDate = ref<string | null>(null)

const monthLabel = computed(() =>
  month.value.toLocaleDateString('nl-BE', { month: 'long', year: 'numeric' }),
)

function shift(months: number) {
  const d = month.value
  month.value = new Date(d.getFullYear(), d.getMonth() + months, 1)
}

function goToday() {
  month.value = new Date(now.getFullYear(), now.getMonth(), 1)
}

function onSelect(date: string) {
  if (!stamp.value) {
    openDate.value = date
  } else if (stamp.value === 'clear') {
    store.setShift(date, null)
  } else {
    // Tapping the same shift again removes it
    store.setShift(date, store.shifts[date] === stamp.value ? null : stamp.value)
  }
}
</script>

<template>
  <div class="mx-auto flex h-dvh max-w-3xl flex-col">
    <header class="flex items-center gap-1 px-2 pt-[max(0.75rem,env(safe-area-inset-top))] pb-2">
      <button
        type="button"
        class="rounded-lg px-3 py-1 text-2xl hover:bg-gray-100"
        aria-label="Vorige maand"
        @click="shift(-1)"
      >
        <span aria-hidden="true">‹</span>
      </button>
      <h1 class="flex-1 text-center">
        <button
          type="button"
          class="text-lg font-bold capitalize"
          aria-live="polite"
          title="Naar vandaag"
          @click="goToday"
        >
          {{ monthLabel }}
        </button>
      </h1>
      <button
        type="button"
        class="rounded-lg px-3 py-1 text-2xl hover:bg-gray-100"
        aria-label="Volgende maand"
        @click="shift(1)"
      >
        <span aria-hidden="true">›</span>
      </button>
      <DataMenu />
    </header>

    <main class="flex min-h-0 flex-1 flex-col overflow-y-auto sm:px-2 sm:pb-2">
      <MonthGrid :month="month" @select="onSelect" />
    </main>

    <ShiftPalette v-model="stamp" />

    <DaySheet v-if="openDate" :date="openDate" @close="openDate = null" />
  </div>
</template>
