<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import MonthGrid from '@/components/MonthGrid.vue'
import ShiftPalette from '@/components/ShiftPalette.vue'
import DayAgenda from '@/components/DayAgenda.vue'
import PlanSheet from '@/components/PlanSheet.vue'
import ShiftSheet from '@/components/ShiftSheet.vue'
import type { CalendarEvent } from '@/lib/types'
import DataMenu from '@/components/DataMenu.vue'
import PageHeader from '@/components/PageHeader.vue'
import AppIcon from '@/components/AppIcon.vue'
import ToastArea from '@/components/ToastArea.vue'
import UndoToast from '@/components/UndoToast.vue'
import { dateKey } from '@/lib/date'
import { shiftName } from '@/lib/shifts'
import { today } from '@/lib/today'
import { viewTransition } from '@/lib/motion'
import { useMediaQuery, WIDE } from '@/lib/media'
import { useCalendarStore } from '@/stores/calendar'

const store = useCalendarStore()
/** Today as a date; follows `today`, which changes at midnight */
const now = computed(() => new Date(`${today.value}T00:00:00`))
const month = ref(new Date(now.value.getFullYear(), now.value.getMonth(), 1))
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

/**
 * The banner at the top, for a few seconds (UndoToast times it): a plan just deleted or a
 * shift just cleared, offered for undo.
 */
type ClearedShift = { date: string; typeId: string }
type Notice =
  /** `start`: only that time of a repeating plan was deleted */
  | { kind: 'plan'; event: CalendarEvent; start?: string }
  /** Every shift cleared while this banner shows: undo puts them all back */
  | { kind: 'shift'; cleared: ClearedShift[] }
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
  if (n.kind === 'plan') {
    return {
      title: 'Plan verwijderd',
      detail: n.start
        ? `${n.event.title}, ${dayFormat.format(new Date(`${n.start}T00:00:00`))}`
        : n.event.repeat
          ? `${n.event.title}, alle keren`
          : n.event.title,
    }
  }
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
  <div
    class="mx-auto flex min-h-0 w-full max-w-3xl flex-1 flex-col bg-white pb-(--tab-bar-space) lg:max-w-6xl"
  >
    <PageHeader>
      <template #start>
        <div class="glass flex items-center rounded-full p-0.5">
          <button
            type="button"
            class="grid size-10 place-items-center rounded-full active:bg-black/5"
            aria-label="Vorige maand"
            @click="shift(-1)"
          >
            <AppIcon name="chevron-left" class="size-5" />
          </button>
          <!-- A calendar page with today's number. Dimmed, not gone, when already there: the
               arrows beside it must stay where they are. -->
          <button
            type="button"
            class="grid size-10 place-items-center rounded-full transition-opacity active:bg-black/5 aria-disabled:opacity-30"
            aria-label="Vandaag"
            title="Vandaag"
            :aria-disabled="atToday || undefined"
            @click="goToday"
          >
            <span
              class="grid size-5.5 place-items-center rounded-md border-2 border-current text-[11px] leading-none font-bold tabular-nums"
              aria-hidden="true"
            >
              {{ now.getDate() }}
            </span>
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
      </template>

      <span class="inline-block first-letter:uppercase">{{ monthName }}</span>
      <span v-if="!isThisYear" class="ml-1.5 font-semibold text-secondary">{{
        month.getFullYear()
      }}</span>

      <template #end>
        <!-- Turns filling in on and off; what to fill in is chosen in the ShiftPalette below -->
        <button
          type="button"
          class="glass flex h-11 min-w-11 items-center justify-center gap-2 rounded-full px-3 text-[15px] font-semibold aria-pressed:bg-black aria-pressed:text-white"
          aria-label="Shifts invullen"
          :aria-pressed="filling"
          @click="filling = !filling"
        >
          <span class="grid grid-cols-2 gap-0.5" aria-hidden="true">
            <span
              v-for="t in store.shiftTypes.slice(0, 4)"
              :key="t.id"
              class="size-2 rounded-[3px]"
              :style="{ backgroundColor: filling ? t.bg : t.fg }"
            />
          </span>
          <span class="max-[22.5rem]:hidden">Shifts</span>
        </button>
        <div class="glass flex items-center rounded-full p-0.5">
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
      </template>
    </PageHeader>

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

    <ShiftPalette
      class="bottom-bar"
      v-model:active="filling"
      v-model:stamp="stamp"
      :nudge="nudge"
    />

    <ToastArea>
      <UndoToast
        v-if="notice && noticeText"
        :key="noticeKey"
        :title="noticeText.title"
        :detail="noticeText.detail"
        @undo="undo"
        @dismiss="notice = null"
      />
    </ToastArea>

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
