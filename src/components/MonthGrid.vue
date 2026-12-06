<script setup lang="ts">
import { computed } from 'vue'
import { dateKey } from '@/lib/date'
import { useCalendarStore } from '@/stores/calendar'
import { personById } from '@/lib/people'
import PersonAvatar from './PersonAvatar.vue'

const props = defineProps<{ month: Date }>()
const emit = defineEmits<{ select: [date: string] }>()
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
      shift?.label,
      ...events.map(
        (e) => [e.time, e.title].filter(Boolean).join(' ') + (e.person ? ` (${e.person.name})` : ''),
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
</script>

<template>
  <div class="flex flex-1 flex-col">
    <div class="grid grid-cols-7 text-center text-xs font-semibold text-gray-500" aria-hidden="true">
      <div v-for="w in weekdays" :key="w" class="py-1">{{ w }}</div>
    </div>

    <div class="grid flex-1 grid-cols-7 gap-px overflow-hidden border-y border-gray-200 bg-gray-200 sm:rounded-xl sm:border-x"
      :style="{ gridTemplateRows: `repeat(${days.length / 7}, minmax(4.5rem, 1fr))` }">
      <button v-for="d in days" :key="d.key" type="button"
        class="relative flex flex-col overflow-hidden p-1 text-left transition active:brightness-95"
        :class="[d.inMonth ? '' : 'opacity-35', d.shift ? '' : 'bg-white']"
        :style="d.shift ? { backgroundColor: d.shift.bg, color: d.shift.fg } : undefined" :aria-label="d.label"
        :aria-current="d.isToday ? 'date' : undefined" @click="emit('select', d.key)">
        <span class="ml-auto inline-flex size-6 shrink-0 items-center justify-center rounded-full text-xs font-semibold"
          :class="[
            d.isToday ? 'bg-gray-900 text-white' : '',
            d.isSunday && !d.isToday ? 'text-red-600' : '',
          ]">{{ d.day }}</span>

        <span v-for="e in d.events.slice(0, 2)" :key="e.id"
          class="truncate leading-tight sm:text-xs flex gap-1 items-center"
          :class="e.person ? 'text-(--person) sm:text-gray-800' : 'text-gray-800'"
          :style="e.person ? { '--person': e.person.color } : undefined">
          <!-- Phones: the person shows as text colour; wider screens: as an avatar -->
          <PersonAvatar v-if="e.person" :person="e.person" class="size-3.5 text-[8px] max-sm:hidden" />
          <span v-if="e.time" class="hidden text-[10px] tabular-nums opacity-60 sm:inline">
            {{ e.time }}
          </span>
          <span class="min-w-0 truncate text-xs">
            {{ e.title }}

          </span>
        </span>
        <span v-if="d.events.length > 2" class="text-[10px] leading-tight text-gray-500">+{{ d.events.length - 2
        }}</span>

        <span v-if="d.shift" class="mt-auto self-center pb-0.5 text-lg font-bold sm:text-2xl" :title="d.shift.label">{{
          d.shift.code }}</span>
      </button>
    </div>
  </div>
</template>
