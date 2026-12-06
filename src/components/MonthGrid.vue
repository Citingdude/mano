<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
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
  })
})

const grid = ref<HTMLElement>()
useHorizontalSwipe(grid, (dir) => emit('swipe', dir))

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
  <div class="flex flex-col">
    <div
      class="grid grid-cols-7 text-center text-xs font-semibold text-gray-500"
      aria-hidden="true"
    >
      <div v-for="w in weekdays" :key="w" class="py-1">{{ w }}</div>
    </div>

    <div
      ref="grid"
      class="month grid grid-cols-7 gap-px overflow-hidden border-y border-gray-200 bg-gray-200 sm:rounded-xl sm:border-x"
      :class="mode === 'fill' && 'outline-2 -outline-offset-2 outline-gray-900 sm:outline-offset-0'"
    >
      <button
        v-for="d in days"
        :key="d.key"
        type="button"
        class="cell relative flex min-h-16 flex-col items-stretch overflow-hidden p-0.5 sm:min-h-24 sm:p-1"
        :class="[
          d.inMonth ? '' : 'opacity-40',
          d.shift ? '' : 'bg-white',
          mode === 'view' && selected === d.key ? 'selected' : '',
        ]"
        :style="d.shift ? { backgroundColor: d.shift.bg, color: d.shift.fg } : undefined"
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
          v-for="e in d.events.slice(0, 2)"
          :key="e.id"
          class="event mt-px flex items-center gap-1 overflow-hidden rounded-sm bg-white/75 pr-0.5 text-[10px] leading-snug whitespace-nowrap text-gray-900 sm:bg-transparent sm:text-xs sm:leading-tight"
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
        <span
          v-if="d.events.length > 2"
          class="px-0.5 text-[10px] leading-tight font-semibold opacity-70"
          >+{{ d.events.length - 2 }}</span
        >
        <span
          v-if="d.shift"
          class="mt-auto self-center pb-0.5 text-2xl font-bold max-sm:hidden"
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
.cell:active {
  scale: none;
  filter: brightness(0.95);
}
/* Phones: a coloured left edge marks whose plan it is (grey: together) */
@media (width < 40rem) {
  .event {
    border-left: 3px solid var(--person);
    padding-left: 0.125rem;
  }
}
.selected {
  box-shadow: inset 0 0 0 2px var(--color-gray-900);
  z-index: 1;
}
</style>
