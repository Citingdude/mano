<script setup lang="ts">
import { computed, useId } from 'vue'
import { useCalendarStore } from '@/stores/calendar'
import { personById } from '@/lib/people'
import { shiftName } from '@/lib/shifts'
import PersonAvatar from './PersonAvatar.vue'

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
  store.eventsOn(props.date).map((e) => ({ ...e, person: personById(e.personId) })),
)
</script>

<template>
  <section
    :aria-labelledby="headingId"
    data-day-agenda
    class="day-agenda bg-white px-3 pt-3 pb-4 sm:px-0 lg:pt-6"
  >
    <div class="mb-2 flex items-center justify-between gap-2">
      <h2 :id="headingId" class="mr-auto font-semibold first-letter:uppercase">{{ label }}</h2>
      <button
        type="button"
        class="inline-flex min-h-9 shrink-0 items-center gap-1 rounded-full px-3 text-sm font-semibold"
        :class="shift ? '' : 'bg-gray-100 text-gray-700'"
        :style="shift ? { backgroundColor: shift.bg, color: shift.fg } : undefined"
        :aria-label="shift ? `Shift: ${shiftName(shift)}, wijzigen` : 'Shift kiezen'"
        @click="emit('shift')"
      >
        <template v-if="shift">
          {{ shift.label }}
          <span v-if="shift.hours" class="font-normal">{{ shift.hours }}</span>
        </template>
        <template v-else>+ Shift</template>
      </button>
      <button
        type="button"
        class="-mr-2 grid size-11 shrink-0 place-items-center rounded-full text-xl text-gray-500 hover:bg-gray-100 active:bg-gray-100"
        aria-label="Dag sluiten"
        @click="emit('close')"
      >
        <span aria-hidden="true">✕</span>
      </button>
    </div>

    <ul v-if="events.length" class="mb-2 divide-y divide-gray-100" role="list">
      <li v-for="e in events" :key="e.id">
        <button
          type="button"
          class="flex min-h-12 w-full items-center gap-3 rounded-lg px-1 text-left hover:bg-gray-50 active:bg-gray-50"
          @click="emit('plan', e.id)"
        >
          <PersonAvatar v-if="e.person" :person="e.person" class="size-7 text-xs" />
          <span
            v-else
            class="inline-flex size-7 shrink-0 items-center justify-center rounded-full bg-gray-200 text-xs"
            aria-hidden="true"
            >♥</span
          >
          <span class="min-w-0 flex-1">
            <span class="block truncate">{{ e.title }}</span>
            <span class="block text-xs text-gray-500">
              {{ e.person?.name ?? 'Samen' }}
            </span>
          </span>
          <time v-if="e.time" class="text-sm text-gray-600 tabular-nums">{{ e.time }}</time>
        </button>
      </li>
    </ul>
    <p v-else class="mb-2 py-2 text-sm text-gray-500">Nog niets gepland</p>

    <button
      type="button"
      class="min-h-12 w-full rounded-xl border-2 border-dashed border-gray-300 font-semibold text-gray-700 hover:bg-gray-50 active:bg-gray-50"
      @click="emit('plan')"
    >
      + Plan toevoegen
    </button>
  </section>
</template>
