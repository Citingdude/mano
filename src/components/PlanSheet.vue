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

const field = 'min-h-11 w-full rounded-lg border border-gray-300 bg-white px-3 text-base'
</script>

<template>
  <BottomSheet
    ref="sheet"
    :title="existing ? 'Plan bewerken' : 'Nieuw plan'"
    @close="emit('close')"
  >
    <template #subtitle>
      <p class="text-sm text-gray-500 first-letter:uppercase">{{ dayLabel }}</p>
    </template>

    <form class="grid gap-3 pt-1" @submit.prevent="save">
      <div class="flex gap-2">
        <input
          v-model="title"
          required
          aria-label="Plan"
          enterkeyhint="done"
          autocomplete="off"
          :class="field"
          class="min-w-0 flex-1"
          placeholder="Bv. Quiz, Film, Etentje…"
        />
        <TimeInput v-model="time" aria-label="Tijd (optioneel)" />
      </div>
      <PersonPicker v-model="personId" />

      <div class="mt-2 flex items-center gap-2">
        <button
          v-if="existing"
          type="button"
          class="mr-auto min-h-11 rounded-lg px-3 font-semibold text-red-700 active:bg-red-50"
          @click="remove"
        >
          Verwijder
        </button>
        <button
          type="submit"
          class="min-h-11 flex-1 rounded-lg bg-gray-900 px-4 font-semibold text-white"
          :class="existing && 'flex-none'"
        >
          {{ existing ? 'Bewaar' : 'Voeg toe' }}
        </button>
      </div>
    </form>
  </BottomSheet>
</template>
