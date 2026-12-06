<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import MonthGrid from '@/components/MonthGrid.vue'
import ShiftPalette from '@/components/ShiftPalette.vue'
import DayAgenda from '@/components/DayAgenda.vue'
import DaySheet from '@/components/DaySheet.vue'
import DataMenu from '@/components/DataMenu.vue'
import { dateKey } from '@/lib/date'
import { useCalendarStore } from '@/stores/calendar'

const store = useCalendarStore()
const now = new Date()
const today = dateKey(now)
const month = ref(new Date(now.getFullYear(), now.getMonth(), 1))
const selected = ref(today)

/** Quick fill mode: taps on days stamp a shift instead of selecting the day */
const filling = ref(false)
const stamp = ref<string | null>(null)
const nudge = ref(0)

/** The day sheet, when open */
const sheet = ref<{ date: string; focusAdd?: boolean; editId?: string } | null>(null)

const monthLabel = computed(() =>
  month.value.toLocaleDateString('nl-BE', { month: 'long', year: 'numeric' }),
)
const isThisMonth = computed(
  () =>
    month.value.getFullYear() === now.getFullYear() && month.value.getMonth() === now.getMonth(),
)

const monthOf = (key: string) => key.slice(0, 7)

/** Shows a month and keeps the selection inside it: today if it's there, else the 1st. */
function showMonth(d: Date, select?: string) {
  month.value = new Date(d.getFullYear(), d.getMonth(), 1)
  const key = dateKey(month.value)
  selected.value = select ?? (monthOf(today) === monthOf(key) ? today : key)
}

function shift(months: number) {
  const d = month.value
  showMonth(new Date(d.getFullYear(), d.getMonth() + months, 1))
}

function goToday() {
  showMonth(now, today)
}

function onSelect(date: string) {
  if (filling.value) {
    if (!stamp.value) nudge.value++
    else if (stamp.value === 'clear') store.setShift(date, null)
    // Tapping the same shift again removes it
    else store.setShift(date, store.shifts[date] === stamp.value ? null : stamp.value)
    return
  }
  if (monthOf(date) !== monthOf(dateKey(month.value))) {
    showMonth(new Date(`${date}T00:00:00`), date)
  } else if (date === selected.value) {
    // A second tap on the selected day opens it
    sheet.value = { date }
  } else {
    selected.value = date
  }
}

watch(filling, (on) => {
  if (!on) {
    stamp.value = null
    nudge.value = 0
  }
})
</script>

<template>
  <div class="mx-auto flex h-dvh max-w-3xl flex-col">
    <header
      class="flex items-center gap-1 px-1 pt-[max(0.5rem,env(safe-area-inset-top))] pb-1 sm:px-2"
    >
      <button
        type="button"
        class="grid size-11 place-items-center rounded-full text-3xl leading-none hover:bg-gray-100"
        aria-label="Vorige maand"
        @click="shift(-1)"
      >
        <span aria-hidden="true">‹</span>
      </button>
      <h1 class="flex-1 text-center text-lg font-bold capitalize" aria-live="polite">
        {{ monthLabel }}
      </h1>
      <button
        type="button"
        class="grid size-11 place-items-center rounded-full text-3xl leading-none hover:bg-gray-100"
        aria-label="Volgende maand"
        @click="shift(1)"
      >
        <span aria-hidden="true">›</span>
      </button>
      <button
        type="button"
        class="min-h-9 rounded-full border border-gray-300 px-3 text-sm font-semibold"
        :class="isThisMonth && selected === today && 'invisible'"
        @click="goToday"
      >
        Vandaag
      </button>
      <DataMenu />
    </header>

    <main class="min-h-0 flex-1 overflow-y-auto overscroll-contain sm:px-2">
      <MonthGrid
        :month="month"
        :selected="selected"
        :mode="filling ? 'fill' : 'view'"
        @select="onSelect"
        @swipe="shift"
      />
      <DayAgenda
        v-if="!filling"
        :date="selected"
        @open="(o) => (sheet = { date: selected, ...o })"
      />
    </main>

    <ShiftPalette v-model:active="filling" v-model:stamp="stamp" :nudge="nudge" />

    <DaySheet
      v-if="sheet"
      :date="sheet.date"
      :focus-add="sheet.focusAdd"
      :edit-id="sheet.editId"
      @close="sheet = null"
    />
  </div>
</template>
