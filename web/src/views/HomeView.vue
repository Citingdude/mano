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
import TabBar from '@/components/TabBar.vue'
import UndoToast from '@/components/UndoToast.vue'
import { month, selected } from '@/lib/calendarView'
import { dateKey } from '@/lib/date'
import { shiftName } from '@/lib/shifts'
import { today } from '@/lib/today'
import { viewTransition } from '@/lib/motion'
import { useMediaQuery, WIDE } from '@/lib/media'
import { useCalendarStore } from '@/stores/calendar'

const store = useCalendarStore()
/** Today as a date; follows `today`, which changes at midnight */
const now = computed(() => new Date(`${today.value}T00:00:00`))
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

/**
 * The banner at the top, for a few seconds (UndoToast times it): a plan just deleted or a
 * shift just cleared, offered for undo, or changes the server refused.
 */
type ClearedShift = { date: string; typeId: string }
type Notice =
  /** `start`: only that time of a repeating plan was deleted */
  | { kind: 'plan'; event: CalendarEvent; start?: string }
  /** Every shift cleared while this banner shows: undo puts them all back */
  | { kind: 'shift'; cleared: ClearedShift[] }
  | { kind: 'refused'; count: number }
const notice = ref<Notice | null>(null)
/** A new key makes a new banner; the same key updates the one showing (and restarts its timer) */
let noticeRun = 0
const noticeKey = ref(0)

function show(n: Notice) {
  notice.value = n
  noticeKey.value = ++noticeRun
}

function onRemoved(event: CalendarEvent, start?: string) {
  show({ kind: 'plan', event, start })
}

/**
 * Clearing several days in a row (fill mode) adds to the banner already showing, rather
 * than replacing it with a new one each time
 */
function onShiftCleared(date: string, typeId: string) {
  const n = notice.value
  if (n?.kind === 'shift') {
    n.cleared = [...n.cleared.filter((c) => c.date !== date), { date, typeId }]
  } else {
    show({ kind: 'shift', cleared: [{ date, typeId }] })
  }
}

const dayFormat = new Intl.DateTimeFormat('nl-BE', {
  weekday: 'long',
  day: 'numeric',
  month: 'long',
})
/** For a list of days: "za 19 dec" */
const shortDayFormat = new Intl.DateTimeFormat('nl-BE', {
  weekday: 'short',
  day: 'numeric',
  month: 'short',
})

const noticeText = computed(() => {
  const n = notice.value
  if (!n) return null
  switch (n.kind) {
    case 'plan':
      return {
        title: 'Plan verwijderd',
        detail: n.start
          ? `${n.event.title}, ${dayFormat.format(new Date(`${n.start}T00:00:00`))}`
          : n.event.repeat
            ? `${n.event.title}, alle keren`
            : n.event.title,
      }
    case 'shift': {
      if (n.cleared.length > 1) {
        const days = n.cleared
          .map((c) => c.date)
          .sort()
          .map((d) => shortDayFormat.format(new Date(`${d}T00:00:00`)))
        return { title: `${n.cleared.length} shiften gewist`, detail: days.join(', ') }
      }
      const { date, typeId } = n.cleared[0]!
      const type = store.shiftTypes.find((t) => t.id === typeId)
      const day = dayFormat.format(new Date(`${date}T00:00:00`))
      return { title: 'Shift gewist', detail: type ? `${shiftName(type)}, ${day}` : day }
    }
    default:
      return {
        title: 'Niet opgeslagen',
        detail:
          (n.count === 1
            ? 'De server weigerde een wijziging.'
            : `De server weigerde ${n.count} wijzigingen.`) + ' Je ziet nu wat er wel bewaard is.',
      }
  }
})

function undo() {
  const n = notice.value
  if (n?.kind === 'plan' && n.start) store.restoreOccurrence(n.event.id, n.start)
  else if (n?.kind === 'plan') store.restoreEvent(n.event)
  else if (n?.kind === 'shift') {
    // Only days that are still empty: a shift may have been set there meanwhile
    for (const { date, typeId } of n.cleared) {
      if (!store.shifts[date]) store.setShift(date, typeId)
    }
  }
  notice.value = null
}

// The server refused changes (they were dropped, and the calendar reloaded): say so
watch(
  () => store.refusedCount,
  (count) => {
    if (!count) return
    const n = notice.value
    if (n?.kind === 'refused') n.count += count
    else show({ kind: 'refused', count })
    store.refusedCount = 0
  },
  { immediate: true },
)

const monthName = computed(() => month.value.toLocaleDateString('nl-BE', { month: 'long' }))
const isThisYear = computed(() => month.value.getFullYear() === now.value.getFullYear())
/** The day the + button adds a plan to: the open one, else today */
const addLabel = computed(() =>
  new Date(`${selected.value ?? today.value}T00:00:00`).toLocaleDateString('nl-BE', {
    day: 'numeric',
    month: 'long',
  }),
)
const isThisMonth = computed(
  () =>
    month.value.getFullYear() === now.value.getFullYear() &&
    month.value.getMonth() === now.value.getMonth(),
)

/** Already showing today: the Vandaag button has nothing to do */
const atToday = computed(
  () => isThisMonth.value && (!selected.value || selected.value === today.value),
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
  showMonth(now.value, selected.value ? today.value : null)
}

/** A plan was saved on another day: go there, with the agenda open if it was */
function onMoved(date: string) {
  showMonth(new Date(`${date}T00:00:00`), selected.value ? date : null)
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
    const previous = store.shifts[date]
    if (!stamp.value) nudge.value++
    else if (stamp.value === 'clear') store.setShift(date, null)
    // Tapping the same shift again removes it
    else store.setShift(date, previous === stamp.value ? null : stamp.value)
    if (previous && !store.shifts[date]) onShiftCleared(date, previous)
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
const layout = reactive({ selected: selected.value, filling: false })
/** Whether the day cells morph on their own; only while the grid changes height */
const morph = ref(false)
let morphRun = 0
/** Whether the grid fills the height: no details below it (wide screens: never below it) */
const expanded = (fill: boolean, sel: string | null) => wide.value || fill || !sel
/** The day's details scroll underneath the tab bar; a month filling the height stops above it */
const underBar = computed(() => !expanded(layout.filling, layout.selected))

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
  <div class="relative mx-auto flex h-dvh max-w-3xl flex-col bg-white lg:max-w-6xl">
    <header class="px-3 pt-[max(0.5rem,env(safe-area-inset-top))] pb-2 sm:px-4">
      <!-- Month in the middle, the pills either side: one row, so the grid gets the height -->
      <div class="grid grid-cols-[1fr_auto_1fr] items-center gap-2 max-[22rem]:gap-1">
        <div class="glass flex items-center justify-self-start rounded-full p-0.5">
          <button
            type="button"
            class="grid size-10 place-items-center rounded-full active:bg-black/5"
            aria-label="Vorige maand"
            @click="shift(-1)"
          >
            <AppIcon name="chevron-left" class="size-5" />
          </button>
          <!-- Back to today. Phones have no room for the word: a calendar page with today's
               number instead. Dimmed, not hidden, when already there: the arrows stay put. -->
          <button
            type="button"
            class="grid h-10 min-w-10 place-items-center rounded-full text-sm font-semibold transition-[opacity,scale] active:bg-black/5 aria-disabled:opacity-35 sm:px-2"
            aria-label="Vandaag"
            :aria-disabled="atToday || undefined"
            @click="goToday"
          >
            <svg
              viewBox="0 0 24 24"
              class="size-6 sm:hidden"
              fill="none"
              stroke="currentColor"
              stroke-width="2"
              stroke-linecap="round"
              aria-hidden="true"
            >
              <rect x="3" y="4" width="18" height="17" rx="4" />
              <path d="M3.5 8.5h17" />
              <text
                x="12"
                y="18"
                text-anchor="middle"
                font-size="9"
                font-weight="700"
                fill="currentColor"
                stroke="none"
              >
                {{ now.getDate() }}
              </text>
            </svg>
            <span class="max-sm:hidden">Vandaag</span>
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
        <h1
          class="text-center text-lg max-[22rem]:text-[15px] leading-tight font-bold tracking-tight"
          aria-live="polite"
        >
          <span class="capitalize">{{ monthName }}</span>
          <!-- Phones: the year on its own line, so long months fit beside the pills -->
          <span
            v-if="!isThisYear"
            class="font-semibold text-secondary max-sm:block max-sm:text-xs sm:ml-1"
            >{{ month.getFullYear() }}</span
          >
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
      :class="underBar && 'scroll-pb-(--tab-bar-height) pb-(--tab-bar-height)'"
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

    <!-- Filling in shifts takes over the bottom bar, like editing does on iOS -->
    <div :class="underBar && 'pointer-events-none absolute inset-x-0 bottom-0 z-10'">
      <ShiftPalette
        class="fill-bar"
        v-if="layout.filling"
        v-model:stamp="stamp"
        :nudge="nudge"
        @done="filling = false"
      />
      <TabBar v-else>
        <button
          type="button"
          class="tab-bar-action grid size-14 place-items-center rounded-full bg-black shadow-lg shadow-black/20"
          aria-label="Shifts invullen"
          title="Shifts invullen"
          @click="filling = true"
        >
          <!-- The shifts' own colours, as in the grid -->
          <span class="grid grid-cols-2 gap-[3px]" aria-hidden="true">
            <span
              v-for="t in store.shiftTypes.slice(0, 4)"
              :key="t.id"
              class="size-2.5 rounded-[3px]"
              :style="{ backgroundColor: t.bg }"
            />
          </span>
        </button>
      </TabBar>
    </div>

    <!-- Undo, or a warning: a banner at the top, clear of the thumb-zone controls -->
    <div
      class="pointer-events-none fixed inset-x-0 top-[max(0.5rem,env(safe-area-inset-top))] z-30 grid justify-items-center px-3"
      aria-live="polite"
    >
      <!-- One grid cell for all: a banner replacing another overlaps it while they swap,
           instead of both squeezing in side by side -->
      <Transition name="toast">
        <UndoToast
          v-if="notice && noticeText"
          :key="noticeKey"
          class="[grid-area:1/1]"
          :title="noticeText.title"
          :detail="noticeText.detail"
          :tone="notice.kind === 'refused' ? 'warning' : 'delete'"
          :undo="notice.kind !== 'refused'"
          :duration="notice.kind === 'refused' ? 8000 : undefined"
          @undo="undo"
          @dismiss="notice = null"
        />
      </Transition>
    </div>

    <PlanSheet
      v-if="sheet?.kind === 'plan'"
      :key="sheet.eventId ?? 'new'"
      :date="sheet.date"
      :event-id="sheet.eventId"
      @removed="onRemoved"
      @moved="onMoved"
      @close="sheet = null"
    />
    <ShiftSheet
      v-else-if="sheet?.kind === 'shift'"
      :date="sheet.date"
      @cleared="(typeId) => onShiftCleared(sheet!.date, typeId)"
      @close="sheet = null"
    />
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
