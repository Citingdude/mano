<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { dateKey } from '@/lib/date'
import { today as currentDay } from '@/lib/today'
import { useCalendarStore } from '@/stores/calendar'
import { usePeopleStore } from '@/stores/people'
import { TOGETHER } from '@/lib/people'
import { shiftName } from '@/lib/shifts'
import { prefersReducedMotion, useHorizontalSwipe } from '@/lib/swipe'

const props = defineProps<{
  month: Date
  /** The selected day; only shown outside fill mode */
  selected: string | null
  /** 'fill': taps stamp shifts, so there is no selection to show */
  mode: 'view' | 'fill'
  /** Stretch the rows to fill the available height (no day agenda below) */
  expand?: boolean
  /**
   * Name every week for the view transition, so each row moves and resizes on its own.
   * Rows rather than days: 6 snapshots instead of 42, which slower (Android) phones
   * feel. Only while the grid changes height; a same-height update needs none of them.
   */
  morph?: boolean
}>()
const emit = defineEmits<{ select: [date: string]; swipe: [dir: 1 | -1] }>()
const store = useCalendarStore()
const people = usePeopleStore()

const weekdays = [
  { short: 'M', long: 'maandag' },
  { short: 'D', long: 'dinsdag' },
  { short: 'W', long: 'woensdag' },
  { short: 'D', long: 'donderdag' },
  { short: 'V', long: 'vrijdag' },
  { short: 'Z', long: 'zaterdag' },
  { short: 'Z', long: 'zondag' },
]

/** One formatter for every label: toLocaleDateString builds a new one per call (slow on phones) */
const dayFormat = new Intl.DateTimeFormat('nl-BE', {
  weekday: 'long',
  day: 'numeric',
  month: 'long',
})

/** The month's days with their shift, plans and label; independent of the cell height */
const baseDays = computed(() => {
  const year = props.month.getFullYear()
  const month = props.month.getMonth()
  const offset = (new Date(year, month, 1).getDay() + 6) % 7
  const daysInMonth = new Date(year, month + 1, 0).getDate()
  const count = Math.ceil((offset + daysInMonth) / 7) * 7
  const today = currentDay.value
  return Array.from({ length: count }, (_, i) => {
    const d = new Date(year, month, 1 - offset + i)
    const key = dateKey(d)
    const shift = store.shiftTypeFor(key)
    const events = store.eventsOn(key).map((e) => ({ ...e, person: people.personById(e.personId) }))
    const label = [
      dayFormat.format(d),
      shift && shiftName(shift),
      ...events.map(
        (e) =>
          [e.dayNumber === 1 && e.time, e.title].filter(Boolean).join(' ') +
          (e.dayCount > 1 ? `, dag ${e.dayNumber} van ${e.dayCount}` : '') +
          (e.person ? ` (${e.person.name})` : ''),
      ),
    ]
      .filter(Boolean)
      .join(', ')
    return {
      key,
      day: d.getDate(),
      inMonth: d.getMonth() === month,
      isToday: key === today,
      isWeekend: d.getDay() === 0 || d.getDay() === 6,
      shift,
      events,
      label,
    }
  })
})

/**
 * The days per week, with as many titles as fit; when some don't, the last line becomes
 * "+N". Kept apart from baseDays so a new cell height (opening a day) only redoes this.
 */
const weeks = computed(() => {
  const { base, withShift } = capacity.value
  const days = baseDays.value.map((d) => {
    const cap = d.shift ? withShift : base
    const shown = d.events.length <= cap.all ? d.events : d.events.slice(0, cap.withMore)
    return { ...d, shown, more: d.events.length - shown.length }
  })
  return Array.from({ length: days.length / 7 }, (_, w) => days.slice(w * 7, w * 7 + 7))
})

const grid = ref<HTMLElement>()

/**
 * Fill mode: the tapped day pops as its new shift lands, and the code bounces in.
 * Web Animations rather than a class, so tapping the same day again replays it.
 */
async function onCell(key: string, e: MouseEvent) {
  const cell = e.currentTarget as HTMLElement
  emit('select', key)
  if (props.mode !== 'fill' || prefersReducedMotion()) return
  await nextTick()
  cell.animate([{ scale: 0.88 }, { scale: 1 }], {
    duration: 380,
    easing: 'cubic-bezier(0.34, 1.56, 0.64, 1)',
  })
  cell.querySelector('.code')?.animate(
    [
      { opacity: 0, scale: 0.4 },
      { opacity: 1, scale: 1 },
    ],
    { duration: 340, delay: 40, easing: 'cubic-bezier(0.34, 1.56, 0.64, 1)', fill: 'backwards' },
  )
}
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
  // The shift code at the bottom of the cell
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
      class="grid grid-cols-7 border-b border-gray-300 text-center text-[13px] text-secondary"
      aria-hidden="true"
    >
      <div v-for="w in weekdays" :key="w.long" class="pb-1.5">
        <span class="sm:hidden">{{ w.short }}</span>
        <span class="capitalize max-sm:hidden">{{ w.long.slice(0, 2) }}</span>
      </div>
    </div>

    <div
      ref="grid"
      class="month flex flex-col gap-px border-b border-gray-300 bg-gray-300"
      :class="expand && 'flex-1'"
    >
      <!-- A week per row: the unit that moves and resizes while the grid morphs -->
      <div
        v-for="week in weeks"
        :key="week[0]!.key"
        class="week grid grid-cols-7 gap-px bg-gray-300"
        :class="expand && 'min-h-20 flex-1 basis-0 grid-rows-[minmax(0,1fr)] sm:min-h-24'"
        :style="{ viewTransitionName: morph ? `week-${week[0]!.key}` : undefined }"
      >
        <button
          v-for="(d, weekday) in week"
          :key="d.key"
          :data-date="d.key"
          type="button"
          class="cell relative flex min-h-20 flex-col items-stretch overflow-hidden px-0.5 pt-0.5 pb-0.5 sm:min-h-24 sm:px-1"
          :class="[
            d.inMonth ? '' : 'outside',
            d.shift ? 'has-shift' : 'bg-white',
            mode === 'view' && selected === d.key && 'selected',
          ]"
          :style="
            d.shift && {
              // Other months: the shift colour faded towards white
              backgroundColor: d.inMonth
                ? d.shift.bg
                : `color-mix(in srgb, ${d.shift.bg} 45%, white)`,
              color: d.shift.fg,
            }
          "
          :aria-label="d.label"
          :aria-current="d.isToday ? 'date' : undefined"
          :aria-pressed="mode === 'view' ? selected === d.key : undefined"
          @click="onCell(d.key, $event)"
        >
          <span class="flex justify-center">
            <span
              class="num grid size-8 place-items-center rounded-full text-base leading-none tabular-nums sm:size-7 sm:text-sm"
              :class="[d.isToday ? 'today' : '', d.isWeekend && !d.isToday ? 'text-secondary' : '']"
              >{{ d.day }}</span
            >
          </span>

          <!-- Titles for a glance at the month, tinted with whose plan it is (grey: together).
               One of several days is a bar through them, named once a week. -->
          <span
            v-for="e in d.shown"
            :key="e.id"
            class="event pill mt-0.5"
            :class="
              e.dayCount > 1 && [
                'bar',
                e.dayNumber > 1 && 'from-before',
                e.dayNumber < e.dayCount && 'goes-on',
              ]
            "
            :style="{
              '--person': (e.person ?? TOGETHER).color,
            }"
          >
            <span
              v-if="e.time && e.dayNumber === 1"
              class="mr-1 tabular-nums opacity-70 max-sm:hidden"
              >{{ e.time }}</span
            >
            <span class="min-w-0 overflow-hidden">{{
              e.dayNumber === 1 || weekday === 0 ? e.title : '\u00a0'
            }}</span>
          </span>
          <span
            v-if="d.more"
            class="more mt-0.5 text-center text-[11px] leading-tight text-secondary tabular-nums"
            >+{{ d.more }}</span
          >
          <!-- The shift: the whole day in its colour, its code big at the bottom -->
          <span
            v-if="d.shift"
            class="code mt-auto self-center text-xl leading-tight font-bold sm:text-2xl"
            :title="shiftName(d.shift)"
            >{{ d.shift.code }}</span
          >
        </button>
      </div>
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

/* Days of other months: dim the content, not the cell (a view-transition snapshot
   drops the cell's own opacity, so it would flash while the grid morphs) */
.outside > * {
  opacity: 0.3;
}
.cell {
  transition: background-color 0.15s ease-out;
}
/* Press and hover darken the day itself, whatever its colour */
.cell:active {
  scale: none;
  filter: brightness(0.95);
}
@media (hover: hover) {
  .cell:hover:not(:active) {
    filter: brightness(0.97);
  }
}

/* Day number: black disc for today, a light disc for the open day */
.num {
  transition:
    background-color 0.15s ease-out,
    color 0.15s ease-out;
}
.today {
  background-color: var(--color-accent);
  color: white;
  font-weight: 600;
}
.selected .num:not(.today) {
  background-color: rgb(0 0 0 / 0.1);
  font-weight: 700;
}

/* Rounded labels, cut off at the edge like iOS does */
.pill {
  display: flex;
  align-items: center;
  overflow: hidden;
  white-space: nowrap;
  border-radius: 0.3125rem;
  padding: 0.125rem 0.25rem;
  font-size: 11px;
  line-height: 1.2;
  font-weight: 600;
  mask-image: linear-gradient(to right, #000 calc(100% - 0.375rem), transparent);
}
/* Plans: plain text, with a thin stripe in the colour of whose plan it is (grey: together) */
.event {
  border-radius: 0;
  border-left: 2px solid var(--person);
  padding: 0 0 0 3px;
  color: var(--color-gray-900);
  font-weight: 500;
  line-height: 1.35;
}
/* Several days: a filled bar, running to the cell's edge (which clips it) where it goes on */
.bar {
  border-radius: 0.1875rem;
  background-color: color-mix(in srgb, var(--person) 24%, white);
  mask-image: none;
}
.bar.from-before {
  margin-left: -0.25rem;
  border-left-color: transparent;
  border-top-left-radius: 0;
  border-bottom-left-radius: 0;
}
.bar.goes-on {
  margin-right: -0.25rem;
  border-top-right-radius: 0;
  border-bottom-right-radius: 0;
}
@media (width >= 40rem) {
  .pill {
    font-size: 12px;
  }
}
</style>
