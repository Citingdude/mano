<script setup lang="ts">
import { computed, ref } from 'vue'
import { useCalendarStore } from '@/stores/calendar'

const props = defineProps<{ date: string }>()
const emit = defineEmits<{ close: [] }>()
const store = useCalendarStore()
const title = ref('')

const label = computed(() =>
  new Date(`${props.date}T00:00:00`).toLocaleDateString('nl-BE', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  }),
)
const current = computed(() => store.shifts[props.date] ?? null)
const events = computed(() => store.eventsOn(props.date))

function add() {
  store.addEvent(props.date, title.value)
  title.value = ''
}
</script>

<template>
  <div
    class="fixed inset-0 z-10 flex items-end justify-center bg-black/30"
    @click.self="emit('close')"
  >
    <div
      class="w-full max-w-lg rounded-t-2xl bg-white p-4 pb-[max(1rem,env(safe-area-inset-bottom))] shadow-xl"
    >
      <div class="mb-3 flex items-center justify-between">
        <h2 class="text-lg font-semibold capitalize">{{ label }}</h2>
        <button type="button" class="rounded-lg px-2 text-xl text-gray-500" @click="emit('close')">
          ✕
        </button>
      </div>

      <h3 class="mb-1 text-xs font-semibold text-gray-500 uppercase">Shift</h3>
      <div class="mb-4 flex flex-wrap gap-2">
        <button
          v-for="t in store.shiftTypes"
          :key="t.id"
          type="button"
          class="rounded-lg border-2 px-3 py-1 text-sm font-semibold"
          :class="current === t.id ? 'border-gray-900' : 'border-transparent'"
          :style="{ backgroundColor: t.bg, color: t.fg }"
          @click="store.setShift(date, current === t.id ? null : t.id)"
        >
          {{ t.label }}
        </button>
      </div>

      <h3 class="mb-1 text-xs font-semibold text-gray-500 uppercase">Plannen</h3>
      <ul class="mb-2 divide-y divide-gray-100">
        <li v-for="e in events" :key="e.id" class="flex items-center justify-between py-2">
          <span>{{ e.title }}</span>
          <button type="button" class="px-2 text-sm text-red-600" @click="store.removeEvent(e.id)">
            Verwijder
          </button>
        </li>
        <li v-if="!events.length" class="py-2 text-sm text-gray-400">Nog niets gepland</li>
      </ul>
      <form class="flex gap-2" @submit.prevent="add">
        <input
          v-model="title"
          class="min-w-0 flex-1 rounded-lg border border-gray-300 px-3 py-2 text-base"
          placeholder="Bv. Quiz, Film, Etentje…"
        />
        <button type="submit" class="rounded-lg bg-gray-900 px-4 py-2 font-semibold text-white">
          Voeg toe
        </button>
      </form>
    </div>
  </div>
</template>
