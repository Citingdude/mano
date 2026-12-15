<script setup lang="ts">
import { computed, ref } from 'vue'
import { useCalendarStore } from '@/stores/calendar'
import type { CalendarEvent } from '@/lib/types'
import BottomSheet from './BottomSheet.vue'
import PersonPicker from './PersonPicker.vue'
import TimeInput from './TimeInput.vue'

/** Adds a plan to a day, or edits one (eventId) */
const props = defineProps<{ date: string; eventId?: string }>()
const emit = defineEmits<{ close: []; removed: [event: CalendarEvent] }>()
const store = useCalendarStore()
const sheet = ref<InstanceType<typeof BottomSheet>>()

const existing = computed(() =>
  props.eventId ? store.eventsOn(props.date).find((e) => e.id === props.eventId) : undefined,
)
const title = ref(existing.value?.title ?? '')
const time = ref(existing.value?.time ?? '')
const personId = ref(existing.value?.personId ?? '')

const dayLabel = new Date(`${props.date}T00:00:00`).toLocaleDateString('nl-BE', {
  weekday: 'long',
  day: 'numeric',
  month: 'long',
})

function save() {
  const fields = { title: title.value, time: time.value, personId: personId.value }
  if (existing.value) store.updateEvent(existing.value.id, fields)
  else store.addEvent(props.date, fields)
  sheet.value?.close()
}

function remove() {
  const e = existing.value
  if (!e) return
  store.removeEvent(e.id)
  emit('removed', e)
  sheet.value?.close()
}
</script>

<template>
  <BottomSheet
    ref="sheet"
    :title="existing ? 'Plan bewerken' : 'Nieuw plan'"
    @close="emit('close')"
  >
    <template #subtitle>
      <p class="text-sm text-secondary first-letter:uppercase">{{ dayLabel }}</p>
    </template>

    <form class="grid gap-4" @submit.prevent="save">
      <!-- Grouped like iOS settings: one white card, rows split by a hairline -->
      <div class="overflow-hidden rounded-xl bg-white">
        <input
          v-model="title"
          required
          aria-label="Plan"
          enterkeyhint="done"
          autocomplete="off"
          class="min-h-12 w-full bg-transparent px-4 text-base outline-none placeholder:text-gray-400"
          placeholder="Bv. Quiz, Film, Etentje…"
        />
        <label class="ml-4 flex min-h-12 items-center border-t border-separator pr-2">
          <span class="flex-1">Tijd</span>
          <TimeInput v-model="time" placeholder="Hele dag" />
        </label>
      </div>

      <div>
        <p class="mb-1.5 px-4 text-[13px] text-secondary uppercase">Voor wie</p>
        <PersonPicker v-model="personId" />
      </div>

      <div class="mt-1 flex flex-col gap-2">
        <button
          type="submit"
          class="min-h-12 rounded-full bg-black px-4 font-semibold text-white active:bg-gray-800"
        >
          {{ existing ? 'Bewaar' : 'Voeg toe' }}
        </button>
        <button
          v-if="existing"
          type="button"
          class="min-h-12 rounded-full bg-white px-4 font-semibold text-danger active:bg-red-50"
          @click="remove"
        >
          Verwijder plan
        </button>
      </div>
    </form>
  </BottomSheet>
</template>
