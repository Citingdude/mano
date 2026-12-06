<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { dateKey } from '@/lib/date'
import { useCalendarStore } from '@/stores/calendar'
import { personById } from '@/lib/people'
import { shiftName } from '@/lib/shifts'
import { prefersReducedMotion, useHorizontalSwipe } from '@/lib/swipe'
import PersonAvatar from './PersonAvatar.vue'

const props = defineProps<{
  month: Date
  /** The selected day; only shown outside fill mode */
  selected: string | null
  /** 'fill': taps stamp shifts, so there is no selection to show */
  mode: 'view' | 'fill'
  /** Stretch the rows to fill the available height (no day agenda below) */
  expand?: boolean
  /**
   * Name every cell for the view transition, so each one moves and resizes on its own.
   * Only while the grid changes height: dozens of resizing snapshots are costly on
   * slower (Android) phones, and a same-height update needs none of them.
   */
  morph?: boolean
}>()
const emit = defineEmits<{ select: [date: string]; swipe: [dir: 1 | -1] }>()
const store = useCalendarStore()

const weekdays = ['MA', 'DI', 'WO', 'DO', 'VR', 'ZA', 'ZO']

const days = computed(() => {
  const year = props.month.getFullYear()
  const month = props.month.getMonth()
  const offset = (new Date(year, month, 1).getDay() + 6) % 7
  const daysInMonth = new Date(year, month + 1, 0).getDate()
  const count = Math.ceil((offset + daysInMonth) / 7) * 7
  const today = dateKey(new Date())
  return Array.from({ length: count }, (_, i) => {
    const d = new Date(year, month, 1 - offset + i)
    const key = dateKey(d)
    const shift = store.shiftTypeFor(key)
    const events = store.eventsOn(key).map((e) => ({ ...e, person: personById(e.personId) }))
    const label = [
      d.toLocaleDateString('nl-BE', { weekday: 'long', day: 'numeric', month: 'long' }),
      shift && shiftName(shift),
      ...events.map(
        (e) =>
          [e.time, e.title].filter(Boolean).join(' ') + (e.person ? ` (${e.person.name})` : ''),
      ),
    ]
      .filter(Boolean)
      .join(', ')
    return {
      key,
      day: d.getDate(),
      inMonth: d.getMonth() === month,
      isToday: key === today,
      isSunday: d.getDay() === 0,
      shift,
      events,
      label,
    }
  }).map((d) => {
    // Show as many titles as fit; when some don't, the last line becomes "+N"
    const cap = d.shift ? capacity.value.withShift : capacity.value.base
    const shown = d.events.length <= cap.all ? d.events : d.events.slice(0, cap.withMore)
    return { ...d, shown, more: d.events.length - shown.length }
  })
})

const grid = ref<HTMLElement>()
useHorizontalSwipe(grid, (dir) => emit('swipe', dir))

/**
 * How many event titles a cell has room for: all of them, or fewer plus the
 * (shorter) "+N" line. Only measured when the rows have a fixed height
 * (expand): otherwise rows grow with their content and measuring would feed
 * back into itself, so a fixed 3 lines applies.
 */
type Fit = { all: number; withMore: number }
const FIXED: Fit = { all: 3, withMore: 2 }
const capacity = ref<{ base: Fit; withShift: Fit }>({ base: FIXED, withShift: FIXED })

function measure() {
  const g = grid.value
  const cell = g?.querySelector<HTMLElement>('.cell')
  if (!props.expand || !g || !cell?.firstElementChild) {
    capacity.value = { base: FIXED, withShift: FIXED }
    return
  }
  const height = (el: Element | null) => (el ? el.getBoundingClientRect().height : 0)
  const cs = getComputedStyle(cell)
  const room =
    cell.clientHeight -
    parseFloat(cs.paddingTop) -
    parseFloat(cs.paddingBottom) -
    height(cell.firstElementChild)
  // Exact (fractional) heights; fall back to the phone/desktop sizes when none is rendered
  const desktop = matchMedia('(width >= 40rem)').matches
  const event = g.querySelector('.event')
  const line = event
    ? height(event) + parseFloat(getComputedStyle(event).marginTop)
    : desktop
      ? 16
      : 14.75
  const more = height(g.querySelector('.more')) || 12.5
  // Desktop shows the shift code at the bottom of the cell (hidden on phones: 0)
  const code = height(g.querySelector('.code'))
  // Small tolerance so rounding never drops a line that fits
  const lines = (h: number) => Math.max(0, Math.floor((h + 0.5) / line))
  const fit = (h: number): Fit => ({ all: lines(h), withMore: Math.max(1, lines(h - more)) })
  const next = { base: fit(room), withShift: fit(room - code) }
  if (JSON.stringify(next) !== JSON.stringify(capacity.value)) capacity.value = next
}

let observer: ResizeObserver | undefined
onMounted(() => {
  observer = new ResizeObserver(() => measure())
  if (grid.value) observer.observe(grid.value)
})
onBeforeUnmount(() => observer?.disconnect())
// flush 'post': measure right after the DOM updates, so the new event counts land in
// the same render (and in the same view-transition snapshot) as the layout change
watch(() => [props.expand, props.month, store.events.length], measure, { flush: 'post' })

// Slide the new month in from the side it comes from
watch(
  () => props.month,
  async (now, before) => {
    if (!before || now.getTime() === before.getTime() || prefersReducedMotion()) return
    const dir = now > before ? 1 : -1
    await nextTick()
    grid.value?.animate(
      [
        { translate: `${dir * 25}% 0`, opacity: 0 },
        { translate: '0 0', opacity: 1 },
      ],
      { duration: 220, easing: 'cubic-bezier(0.2, 0.8, 0.2, 1)' },
    )
  },
)
</script>

<template>
  <div class="month-grid flex flex-col" :class="expand && 'min-h-0 flex-1'">
    <div
      class="grid grid-cols-7 text-center text-xs font-semibold text-gray-500"
      aria-hidden="true"
    >
      <div v-for="w in weekdays" :key="w" class="py-1">{{ w }}</div>
    </div>

    <div
      ref="grid"
      class="month grid grid-cols-7 gap-px overflow-hidden border-y border-gray-200 bg-gray-200 sm:rounded-xl sm:border-x"
      :class="[
        mode === 'fill' && 'outline-2 -outline-offset-2 outline-gray-900 sm:outline-offset-0',
        expand && 'flex-1 auto-rows-fr',
      ]"
    >
      <button
        v-for="d in days"
        :key="d.key"
        :data-date="d.key"
        type="button"
        class="cell relative flex min-h-16 flex-col items-stretch overflow-hidden p-0.5 sm:min-h-24 sm:p-1"
        :class="[
          d.inMonth ? '' : 'outside',
          d.shift ? '' : d.inMonth ? 'bg-white' : 'bg-gray-100',
          mode === 'view' && selected === d.key ? 'selected' : '',
        ]"
        :style="{
          // Each day morphs on its own when the grid changes height (see main.css)
          viewTransitionName: morph ? `day-${d.key}` : undefined,
          ...(d.shift && {
            // Other months: the shift colour faded towards the grid's grey
            backgroundColor: d.inMonth
              ? d.shift.bg
              : `color-mix(in srgb, ${d.shift.bg} 40%, var(--color-gray-200))`,
            color: d.shift.fg,
          }),
        }"
        :aria-label="d.label"
        :aria-current="d.isToday ? 'date' : undefined"
        :aria-pressed="mode === 'view' ? selected === d.key : undefined"
        @click="emit('select', d.key)"
      >
        <span class="flex w-full items-center">
          <!-- Phones: the shift code shares the top row, leaving room for titles -->
          <span v-if="d.shift" class="pl-0.5 text-[11px] font-bold sm:hidden">{{
            d.shift.code
          }}</span>
          <span
            class="ml-auto inline-flex size-6 shrink-0 items-center justify-center rounded-full text-xs font-semibold"
            :class="[
              d.isToday ? 'bg-gray-900 text-white' : '',
              d.isSunday && !d.isToday ? 'text-red-600' : '',
            ]"
            >{{ d.day }}</span
          >
        </span>

        <!-- Titles for a glance at the month; the person shows as a coloured edge (phones) or avatar -->
        <span
          v-for="e in d.shown"
          :key="e.id"
          class="event mt-px flex items-center gap-1 overflow-hidden text-[10px] leading-snug font-medium whitespace-nowrap text-gray-900 sm:text-xs sm:leading-tight sm:font-normal"
          :style="{ '--person': e.person?.color ?? 'var(--color-gray-400)' }"
        >
          <PersonAvatar
            v-if="e.person"
            :person="e.person"
            class="size-3.5 text-[8px] max-sm:hidden"
          />
          <span v-if="e.time" class="text-[10px] tabular-nums opacity-60 max-sm:hidden">{{
            e.time
          }}</span>
          <span class="min-w-0 overflow-hidden sm:text-ellipsis">{{ e.title }}</span>
        </span>
        <span v-if="d.more" class="more px-0.5 text-[10px] leading-tight font-semibold opacity-70"
          >+{{ d.more }}</span
        >
        <span
          v-if="d.shift"
          class="code mt-auto self-center pb-0.5 text-2xl font-bold max-sm:hidden"
          :title="shiftName(d.shift)"
          >{{ d.shift.code }}</span
        >
      </button>
    </div>
  </div>
</template>

<style scoped>
.month {
  /* Horizontal swipes change the month; vertical ones still scroll the page */
  touch-action: pan-y;
  -webkit-touch-callout: none;
  user-select: none;
}
.cell {
  transition: background-color 0.15s ease-out;
}
/* Days of other months: dim the content, not the cell (a view-transition snapshot
   drops the cell's own opacity, so it would flash white while the grid morphs) */
.outside > * {
  opacity: 0.4;
}
.cell:active {
  scale: none;
  filter: brightness(0.95);
}
/* Phones: a thin coloured stripe marks whose plan it is (grey: together) */
@media (width < 40rem) {
  .event {
    border-left: 2px solid var(--person);
    padding-left: 3px;
  }
}
.selected {
  box-shadow: inset 0 0 0 2px var(--color-gray-900);
  z-index: 1;
}
</style>
