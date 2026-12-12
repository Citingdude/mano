<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import MonthGrid from '@/components/MonthGrid.vue'
import ShiftPalette from '@/components/ShiftPalette.vue'
import DayAgenda from '@/components/DayAgenda.vue'
import PlanSheet from '@/components/PlanSheet.vue'
import ShiftSheet from '@/components/ShiftSheet.vue'
import type { CalendarEvent } from '@/lib/types'
import DataMenu from '@/components/DataMenu.vue'
import { dateKey } from '@/lib/date'
import { viewTransition } from '@/lib/motion'
import { useMediaQuery, WIDE } from '@/lib/media'
import { useCalendarStore } from '@/stores/calendar'

const store = useCalendarStore()
const now = new Date()
const today = dateKey(now)
const month = ref(new Date(now.getFullYear(), now.getMonth(), 1))
/** The day whose agenda shows below the grid; none by default, so the month fills the screen */
const selected = ref<string | null>(null)
/** Wide screens show the day's details beside the month, which then always fills the height */
const wide = useMediaQuery(WIDE)

/** Quick fill mode: taps on days stamp a shift instead of selecting the day */
const filling = ref(false)
const stamp = ref<string | null>(null)
const nudge = ref(0)

/** The open sheet, if any: a plan to add or edit, or the shift picker */
const sheet = ref<
  { kind: 'plan'; date: string; eventId?: string } | { kind: 'shift'; date: string } | null
>(null)

/** The plan just deleted, offered for undo for a few seconds */
const removed = ref<CalendarEvent | null>(null)
let removedTimer: ReturnType<typeof setTimeout> | undefined

function onRemoved(e: CalendarEvent) {
  removed.value = e
  clearTimeout(removedTimer)
  removedTimer = setTimeout(() => (removed.value = null), 6000)
}

function undoRemove() {
  if (removed.value) store.restoreEvent(removed.value)
  removed.value = null
  clearTimeout(removedTimer)
}

const monthLabel = computed(() =>
  month.value.toLocaleDateString('nl-BE', { month: 'long', year: 'numeric' }),
)
const isThisMonth = computed(
  () =>
    month.value.getFullYear() === now.getFullYear() && month.value.getMonth() === now.getMonth(),
)

const monthOf = (key: string) => key.slice(0, 7)

/** Shows a month; the selection only survives when a day in it is given. */
function showMonth(d: Date, select: string | null = null) {
  month.value = new Date(d.getFullYear(), d.getMonth(), 1)
  selected.value = select
}

function shift(months: number) {
  const d = month.value
  showMonth(new Date(d.getFullYear(), d.getMonth() + months, 1))
}

/** Back to this month; jumps the open agenda to today, if one is open */
function goToday() {
  showMonth(now, selected.value ? today : null)
}

function closeDay() {
  selected.value = null
}

// Esc closes the day (the sheet handles its own Esc)
function onKeydown(e: KeyboardEvent) {
  if (e.key === 'Escape' && !e.defaultPrevented && !sheet.value && !filling.value) closeDay()
}
onMounted(() => window.addEventListener('keydown', onKeydown))
onBeforeUnmount(() => window.removeEventListener('keydown', onKeydown))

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
    // A second tap on the selected day closes it again
    closeDay()
  } else {
    selected.value = date
  }
}

/**
 * What the layout shows. It follows `selected` and `filling` through a view
 * transition, so the grid morphs to its new height while the day details slide
 * in or out. A month change applies at once: the grid has its own slide for that.
 */
const layout = reactive({ selected: null as string | null, filling: false })
/** Whether the day cells morph on their own; only while the grid changes height */
const morph = ref(false)
let morphRun = 0
/** Whether the grid fills the height: no details below it (wide screens: never below it) */
const expanded = (fill: boolean, sel: string | null) => wide.value || fill || !sel

watch([selected, filling, month], ([sel, fill, m], [prevSel, , prevMonth]) => {
  // Closing from inside the details (✕, Esc) would drop focus: hand it to the day
  const refocus =
    !sel && prevSel && document.activeElement?.closest('[data-day-agenda]') ? prevSel : null
  const apply = () => {
    layout.selected = sel
    layout.filling = fill
  }
  // Set before the transition starts, so the old snapshot already has the cells named
  const run = ++morphRun
  // The grid changes height when the details open or close, and when the fill bar
  // (taller than the plain one) comes or goes
  morph.value =
    m === prevMonth &&
    (fill !== layout.filling || expanded(fill, sel) !== expanded(layout.filling, layout.selected))
  const transition = m !== prevMonth ? (apply(), null) : viewTransition(apply)
  if (!transition) morph.value = false
  else if (morph.value)
    transition.finished.finally(() => {
      if (run === morphRun) morph.value = false
    })
  if (refocus) {
    const focusDay = () => document.querySelector<HTMLElement>(`[data-date="${refocus}"]`)?.focus()
    if (transition) transition.updateCallbackDone.then(focusDay)
    else requestAnimationFrame(focusDay)
  }
})

watch(filling, (on) => {
  if (!on) {
    stamp.value = null
    nudge.value = 0
  }
})
</script>

<template>
  <div class="mx-auto flex h-dvh max-w-3xl flex-col lg:max-w-6xl">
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
        :class="isThisMonth && (!selected || selected === today) && 'invisible'"
        @click="goToday"
      >
        Vandaag
      </button>
      <DataMenu />
    </header>

    <!-- Phones and tablets: the day's details below the month. Wide screens: beside it. -->
    <main
      class="flex min-h-0 flex-1 flex-col overflow-y-auto overscroll-contain sm:px-2 lg:flex-row lg:gap-6 lg:overflow-hidden lg:px-4"
    >
      <MonthGrid
        class="lg:min-w-0"
        :month="month"
        :selected="layout.selected"
        :mode="layout.filling ? 'fill' : 'view'"
        :expand="expanded(layout.filling, layout.selected)"
        :morph="morph"
        @select="onSelect"
        @swipe="shift"
      />
      <!-- A side panel on wide screens only; elsewhere it adds no box of its own -->
      <aside class="contents lg:block lg:w-80 lg:shrink-0 lg:overflow-y-auto lg:overscroll-contain">
        <DayAgenda
          v-if="!layout.filling && layout.selected"
          :date="layout.selected"
          @plan="(id) => (sheet = { kind: 'plan', date: selected as string, eventId: id })"
          @shift="sheet = { kind: 'shift', date: selected as string }"
          @close="closeDay"
        />
        <!-- Wide screens keep the panel: say what goes there -->
        <p
          v-else
          class="day-agenda mt-6 hidden rounded-xl border-2 border-dashed border-gray-200 px-4 py-10 text-center text-sm text-balance text-gray-500 lg:block"
        >
          <template v-if="layout.filling"
            >Klik op dagen in de maand om de shift in te vullen</template
          >
          <template v-else>Kies een dag om de plannen en de shift te zien</template>
        </p>
      </aside>
    </main>

    <ShiftPalette
      class="bottom-bar"
      v-model:active="filling"
      v-model:stamp="stamp"
      :nudge="nudge"
    />

    <!-- Undo for a deleted plan -->
    <div
      class="pointer-events-none fixed inset-x-0 bottom-[calc(5rem+env(safe-area-inset-bottom))] z-20 flex justify-center px-4"
      aria-live="polite"
    >
      <Transition name="toast">
        <div
          v-if="removed"
          class="pointer-events-auto flex max-w-sm min-w-0 items-center gap-2 rounded-xl bg-gray-900 py-1 pr-1 pl-4 text-sm text-white shadow-lg"
        >
          <span class="min-w-0 flex-1 truncate">‘{{ removed.title }}’ verwijderd</span>
          <button
            type="button"
            class="min-h-11 shrink-0 rounded-lg px-3 font-semibold text-amber-300 active:bg-white/10"
            @click="undoRemove"
          >
            Ongedaan maken
          </button>
        </div>
      </Transition>
    </div>

    <PlanSheet
      v-if="sheet?.kind === 'plan'"
      :key="sheet.eventId ?? 'new'"
      :date="sheet.date"
      :event-id="sheet.eventId"
      @removed="onRemoved"
      @close="sheet = null"
    />
    <ShiftSheet v-else-if="sheet?.kind === 'shift'" :date="sheet.date" @close="sheet = null" />
  </div>
</template>

<style scoped>
/* Undo notice: rise and fade in, sink and fade out */
.toast-enter-active {
  transition:
    opacity 0.2s ease-out,
    translate 0.25s cubic-bezier(0.2, 0.8, 0.2, 1);
}
.toast-leave-active {
  transition:
    opacity 0.15s ease-in,
    translate 0.15s ease-in;
}
.toast-enter-from,
.toast-leave-to {
  opacity: 0;
  @media (prefers-reduced-motion: no-preference) {
    translate: 0 1rem;
  }
}
</style>
