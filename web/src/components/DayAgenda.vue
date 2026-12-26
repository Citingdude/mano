<script setup lang="ts">
import { computed, useId } from 'vue'
import { useCalendarStore } from '@/stores/calendar'
import { usePeopleStore } from '@/stores/people'
import { TOGETHER } from '@/lib/people'
import { formatDays } from '@/lib/date'
import { addDays, REPEAT_LABELS } from '@/lib/recurrence'
import { shiftName } from '@/lib/shifts'
import PersonAvatar from './PersonAvatar.vue'
import AppIcon from './AppIcon.vue'

const props = defineProps<{ date: string }>()
const emit = defineEmits<{
  /** Open the plan sheet: to edit a plan (its id), or to add one (no id) */
  plan: [id?: string]
  /** Open the shift picker */
  shift: []
  /** Deselect the day, giving the month the full height again */
  close: []
}>()
const store = useCalendarStore()
const people = usePeopleStore()
const headingId = useId()

const label = computed(() =>
  new Date(`${props.date}T00:00:00`).toLocaleDateString('nl-BE', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  }),
)
const shift = computed(() => store.shiftTypeFor(props.date))
const events = computed(() =>
  store.eventsOn(props.date).map((e) => ({
    ...e,
    person: people.personById(e.personId),
    /** What else there is to know: on which days, and how often it comes back */
    days: [
      e.dayCount > 1 && formatDays(e.start, addDays(e.start, e.dayCount - 1)),
      e.repeat && REPEAT_LABELS[e.repeat],
    ]
      .filter(Boolean)
      .join(' · '),
  })),
)
</script>

<template>
  <section
    :aria-labelledby="headingId"
    data-day-agenda
    class="day-agenda bg-white px-4 pt-4 pb-4 sm:px-2 lg:pt-6"
  >
    <div class="mb-3 flex items-center justify-between gap-2">
      <h2 :id="headingId" class="mr-auto text-xl font-bold tracking-tight first-letter:uppercase">
        {{ label }}
      </h2>
      <button
        type="button"
        class="inline-flex min-h-8 shrink-0 items-center gap-1 rounded-full px-3 text-sm font-semibold"
        :class="shift ? '' : 'bg-canvas'"
        :style="shift ? { backgroundColor: shift.bg, color: shift.fg } : undefined"
        :aria-label="shift ? `Shift: ${shiftName(shift)}, wijzigen` : 'Shift kiezen'"
        @click="emit('shift')"
      >
        <template v-if="shift">
          {{ shift.label }}
          <span v-if="shift.hours" class="font-normal">{{ shift.hours }}</span>
        </template>
        <template v-else><AppIcon name="plus" class="-ml-0.5 size-4" /> Shift</template>
      </button>
      <!-- A small grey disc, with a full-size touch target around it -->
      <button
        type="button"
        class="-mr-1.5 grid size-11 shrink-0 place-items-center rounded-full"
        aria-label="Dag sluiten"
        @click="emit('close')"
      >
        <span class="grid size-8 place-items-center rounded-full bg-canvas text-secondary">
          <AppIcon name="xmark" class="size-4" />
        </span>
      </button>
    </div>

    <ul v-if="events.length" class="mb-3" role="list">
      <li v-for="e in events" :key="e.id">
        <button
          type="button"
          class="flex min-h-14 w-full items-stretch gap-3 rounded-xl py-1.5 pr-2 pl-1 text-left active:bg-black/5 hover:bg-black/[0.03]"
          @click="emit('plan', e.id)"
        >
          <!-- Whose plan: a coloured bar, like an iOS calendar's -->
          <span
            class="w-1 shrink-0 rounded-full"
            :style="{ backgroundColor: (e.person ?? TOGETHER).color }"
            aria-hidden="true"
          />
          <span class="flex min-w-0 flex-1 flex-col justify-center">
            <span class="truncate font-semibold">{{ e.title }}</span>
            <span class="flex items-center gap-1.5 text-sm text-secondary">
              <PersonAvatar :person="e.person ?? TOGETHER" class="size-4 text-[9px]" />
              {{ (e.person ?? TOGETHER).name }}
              <span v-if="e.days" class="min-w-0 truncate">· {{ e.days }}</span>
            </span>
          </span>
          <!-- The time is when it starts: only on its first day -->
          <time
            v-if="e.time && e.dayNumber === 1"
            class="self-center text-sm text-secondary tabular-nums"
            >{{ e.time }}</time
          >
          <span v-else-if="e.dayCount === 1" class="self-center text-sm text-secondary"
            >hele dag</span
          >
        </button>
      </li>
    </ul>
    <p v-else class="mb-3 py-2 text-secondary">Nog niets gepland</p>

    <button
      type="button"
      class="flex min-h-12 w-full items-center justify-center gap-1.5 rounded-full bg-canvas font-semibold active:bg-gray-200"
      @click="emit('plan')"
    >
      <AppIcon name="plus" class="size-5" />
      Plan toevoegen
    </button>
  </section>
</template>
