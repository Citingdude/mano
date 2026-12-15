<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import MonthGrid from '@/components/MonthGrid.vue'
import ShiftPalette from '@/components/ShiftPalette.vue'
import DayAgenda from '@/components/DayAgenda.vue'
import PlanSheet from '@/components/PlanSheet.vue'
import ShiftSheet from '@/components/ShiftSheet.vue'
import type { CalendarEvent } from '@/lib/types'
import DataMenu from '@/components/DataMenu.vue'
import AppIcon from '@/components/AppIcon.vue'
import UndoToast from '@/components/UndoToast.vue'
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

/** The plan just deleted, offered for undo for a few seconds (UndoToast times it) */
const removed = ref<CalendarEvent | null>(null)

function onRemoved(e: CalendarEvent) {
  removed.value = e
}

function undoRemove() {
  if (removed.value) store.restoreEvent(removed.value)
  removed.value = null
}

const monthName = computed(() => month.value.toLocaleDateString('nl-BE', { month: 'long' }))
const isThisYear = computed(() => month.value.getFullYear() === now.getFullYear())
/** The day the + button adds a plan to: the open one, else today */
const addLabel = computed(() =>
  new Date(`${selected.value ?? today}T00:00:00`).toLocaleDateString('nl-BE', {
    day: 'numeric',
    month: 'long',
  }),
)
const isThisMonth = computed(
  () =>
    month.value.getFullYear() === now.getFullYear() && month.value.getMonth() === now.getMonth(),
)

/** Already showing today: the Vandaag button has nothing to do */
const atToday = computed(() => isThisMonth.value && (!selected.value || selected.value === today))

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
  <div class="mx-auto flex h-dvh max-w-3xl flex-col bg-white lg:max-w-6xl">
    <header class="px-3 pt-[max(0.5rem,env(safe-area-inset-top))] pb-2 sm:px-4">
      <!-- Month in the middle, the pills either side: one row, so the grid gets the height -->
      <div class="grid grid-cols-[1fr_auto_1fr] items-center gap-2">
        <div class="glass flex items-center justify-self-start rounded-full p-0.5">
          <button
            type="button"
            class="grid size-10 place-items-center rounded-full active:bg-black/5"
            aria-label="Vorige maand"
            @click="shift(-1)"
          >
            <AppIcon name="chevron-left" class="size-5" />
          </button>
          <button
            type="button"
            class="grid size-10 place-items-center rounded-full active:bg-black/5"
            aria-label="Volgende maand"
            @click="shift(1)"
          >
            <AppIcon name="chevron-right" class="size-5" />
          </button>
        </div>
        <h1 class="text-center text-lg leading-tight font-bold tracking-tight" aria-live="polite">
          <span class="capitalize">{{ monthName }}</span>
          <span v-if="!isThisYear" class="ml-1 font-semibold text-secondary">{{
            month.getFullYear()
          }}</span>
        </h1>
        <div class="glass flex items-center justify-self-end rounded-full p-0.5">
          <button
            type="button"
            class="grid size-10 place-items-center rounded-full active:bg-black/5"
            :aria-label="`Plan toevoegen op ${addLabel}`"
            @click="sheet = { kind: 'plan', date: selected ?? today }"
          >
            <AppIcon name="plus" class="size-5" />
          </button>
          <DataMenu />
        </div>
      </div>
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
          class="day-agenda mt-6 hidden rounded-2xl bg-canvas px-4 py-10 text-center text-sm text-balance text-secondary lg:block"
        >
          <template v-if="layout.filling"
            >Klik op dagen in de maand om de shift in te vullen</template
          >
          <template v-else>Kies een dag om de plannen en de shift te zien</template>
        </p>
      </aside>
    </main>

    <ShiftPalette class="bottom-bar" v-model:active="filling" v-model:stamp="stamp" :nudge="nudge">
      <button
        type="button"
        class="glass min-h-11 rounded-full px-5 font-semibold transition-opacity"
        :class="atToday && 'pointer-events-none opacity-0'"
        :tabindex="atToday ? -1 : undefined"
        :aria-hidden="atToday || undefined"
        @click="goToday"
      >
        Vandaag
      </button>
    </ShiftPalette>

    <!-- Undo for a deleted plan: a banner at the top, clear of the thumb-zone controls -->
    <div
      class="pointer-events-none fixed inset-x-0 top-[max(0.5rem,env(safe-area-inset-top))] z-30 flex justify-center px-3"
      aria-live="polite"
    >
      <Transition name="toast">
        <UndoToast
          v-if="removed"
          :key="removed.id"
          title="Plan verwijderd"
          :detail="removed.title"
          @undo="undoRemove"
          @dismiss="removed = null"
        />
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
/* Undo banner: drops in from the top with a little overshoot, slides back up to leave */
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
