<script setup lang="ts">
import { computed, onMounted, ref, useId } from 'vue'
import { useCalendarStore } from '@/stores/calendar'
import { polyfillClosedBy } from '@/lib/dialog'

const props = defineProps<{ date: string }>()
const emit = defineEmits<{ close: [] }>()
const store = useCalendarStore()
const title = ref('')
const dialog = ref<HTMLDialogElement>()
const titleId = useId()

const label = computed(() =>
  new Date(`${props.date}T00:00:00`).toLocaleDateString('nl-BE', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  }),
)
const current = computed(() => store.shifts[props.date] ?? null)
const events = computed(() => store.eventsOn(props.date))

onMounted(() => {
  if (!dialog.value) return
  polyfillClosedBy(dialog.value)
  dialog.value.showModal()
})

function add() {
  store.addEvent(props.date, title.value)
  title.value = ''
}
</script>

<template>
  <!-- Native modal: Esc, back gesture, tap outside (closedby), focus trap and focus return -->
  <dialog
    ref="dialog"
    closedby="any"
    :aria-labelledby="titleId"
    class="sheet mx-auto mt-auto mb-0 max-h-[85dvh] w-full max-w-lg rounded-t-2xl bg-white p-4 pb-[max(1rem,env(safe-area-inset-bottom))] shadow-xl"
    @close="emit('close')"
  >
    <div class="mb-3 flex items-center justify-between">
      <h1 :id="titleId" class="text-lg font-semibold capitalize">{{ label }}</h1>
      <button
        type="button"
        class="rounded-lg px-2 text-xl text-gray-500"
        aria-label="Sluiten"
        @click="dialog?.close()"
      >
        <span aria-hidden="true">✕</span>
      </button>
    </div>

    <h2 class="mb-1 text-xs font-semibold text-gray-500 uppercase">Shift</h2>
    <div class="mb-4 flex flex-wrap gap-2" role="group" aria-label="Shift">
      <button
        v-for="t in store.shiftTypes"
        :key="t.id"
        type="button"
        class="rounded-lg border-2 px-3 py-1 text-sm font-semibold"
        :class="current === t.id ? 'border-gray-900' : 'border-transparent'"
        :style="{ backgroundColor: t.bg, color: t.fg }"
        :aria-pressed="current === t.id"
        @click="store.setShift(date, current === t.id ? null : t.id)"
      >
        {{ t.label }}
      </button>
    </div>

    <h2 class="mb-1 text-xs font-semibold text-gray-500 uppercase">Plannen</h2>
    <ul class="mb-2 divide-y divide-gray-100" role="list">
      <li v-for="e in events" :key="e.id" class="flex items-center justify-between py-2">
        <span>{{ e.title }}</span>
        <button
          type="button"
          class="px-2 text-sm text-red-600"
          :aria-label="`Verwijder ${e.title}`"
          @click="store.removeEvent(e.id)"
        >
          Verwijder
        </button>
      </li>
      <li v-if="!events.length" class="py-2 text-sm text-gray-400">Nog niets gepland</li>
    </ul>
    <form class="flex gap-2" @submit.prevent="add">
      <input
        v-model="title"
        required
        aria-label="Nieuw plan"
        enterkeyhint="done"
        autocomplete="off"
        class="min-w-0 flex-1 rounded-lg border border-gray-300 px-3 py-2 text-base"
        placeholder="Bv. Quiz, Film, Etentje…"
      />
      <button type="submit" class="rounded-lg bg-gray-900 px-4 py-2 font-semibold text-white">
        Voeg toe
      </button>
    </form>
  </dialog>
</template>

<style scoped>
.sheet::backdrop {
  background-color: rgb(0 0 0 / 0.3);
}

/* Entry animation only: the parent unmounts the sheet on close */
.sheet[open] {
  opacity: 1;
  transition: opacity 0.2s ease-out;
  @starting-style {
    opacity: 0;
  }

  @media (prefers-reduced-motion: no-preference) {
    translate: 0 0;
    transition:
      opacity 0.2s ease-out,
      translate 0.25s ease-out;
    @starting-style {
      translate: 0 100%;
    }
  }
}
.sheet[open]::backdrop {
  transition: background-color 0.2s ease-out;
  @starting-style {
    background-color: transparent;
  }
}
</style>
