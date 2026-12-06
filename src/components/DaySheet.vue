<script setup lang="ts">
import { computed, nextTick, onMounted, ref, useId } from 'vue'
import { useCalendarStore } from '@/stores/calendar'
import type { CalendarEvent } from '@/lib/types'
import { personById } from '@/lib/people'
import PersonAvatar from './PersonAvatar.vue'
import PersonPicker from './PersonPicker.vue'
import { polyfillClosedBy } from '@/lib/dialog'

const props = defineProps<{ date: string }>()
const emit = defineEmits<{ close: [] }>()
const store = useCalendarStore()
const title = ref('')
const time = ref('')
const personId = ref('')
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
  store.addEvent(props.date, { title: title.value, time: time.value, personId: personId.value })
  title.value = ''
  time.value = ''
}

// Inline editing: one event at a time
const editingId = ref<string | null>(null)
const editTitle = ref('')
const editTime = ref('')
const editPersonId = ref('')
/** Focuses the edit field when it appears */
const vFocus = { mounted: (el: HTMLElement) => el.focus() }
const list = ref<HTMLUListElement>()

function startEdit(e: CalendarEvent) {
  editingId.value = e.id
  editTitle.value = e.title
  editTime.value = e.time ?? ''
  editPersonId.value = e.personId ?? ''
}

/** Accessible name for an event, e.g. "19:30 Quiz, Glenn" */
function describe(e: CalendarEvent) {
  const who = personById(e.personId)?.name
  return [e.time, e.title].filter(Boolean).join(' ') + (who ? `, ${who}` : '')
}

/** Closes the editor and returns focus to the event's edit button. */
async function stopEdit() {
  const id = editingId.value
  editingId.value = null
  await nextTick()
  list.value?.querySelector<HTMLElement>(`[data-edit="${id}"]`)?.focus()
}

function saveEdit() {
  if (editingId.value) {
    store.updateEvent(editingId.value, {
      title: editTitle.value,
      time: editTime.value,
      personId: editPersonId.value,
    })
  }
  stopEdit()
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
    <ul ref="list" class="mb-2 divide-y divide-gray-100" role="list">
      <li v-for="e in events" :key="e.id" class="py-2">
        <form
          v-if="editingId === e.id"
          class="flex flex-wrap gap-2"
          @submit.prevent="saveEdit"
          @keydown.esc.prevent.stop="stopEdit"
        >
          <input
            v-model="editTitle"
            v-focus
            required
            aria-label="Plan"
            enterkeyhint="done"
            autocomplete="off"
            class="min-w-0 flex-1 rounded-lg border border-gray-300 px-3 py-2 text-base"
          />
          <input
            v-model="editTime"
            type="time"
            aria-label="Tijd (optioneel)"
            class="w-28 shrink-0 rounded-lg border border-gray-300 px-2 py-2 text-base"
          />
          <PersonPicker v-model="editPersonId" class="w-full" />
          <div class="flex w-full justify-end gap-2">
            <button type="button" class="rounded-lg px-3 py-1 text-sm" @click="stopEdit">
              Annuleer
            </button>
            <button
              type="submit"
              class="rounded-lg bg-gray-900 px-3 py-1 text-sm font-semibold text-white"
            >
              Bewaar
            </button>
          </div>
        </form>
        <div v-else class="flex items-center justify-between gap-2">
          <button
            type="button"
            class="flex min-w-0 flex-1 items-baseline gap-2 text-left"
            :data-edit="e.id"
            :aria-label="`Bewerk ${describe(e)}`"
            @click="startEdit(e)"
          >
            <PersonAvatar
              v-if="personById(e.personId)"
              :person="personById(e.personId)!"
              class="size-5 self-center text-[10px]"
            />
            <time v-if="e.time" class="text-sm text-gray-500 tabular-nums">{{ e.time }}</time>
            <span class="truncate">{{ e.title }}</span>
          </button>
          <button
            type="button"
            class="px-2 text-sm text-red-600"
            :aria-label="`Verwijder ${describe(e)}`"
            @click="store.removeEvent(e.id)"
          >
            Verwijder
          </button>
        </div>
      </li>
      <li v-if="!events.length" class="py-2 text-sm text-gray-400">Nog niets gepland</li>
    </ul>
    <form class="flex flex-wrap gap-2" @submit.prevent="add">
      <input
        v-model="title"
        required
        aria-label="Nieuw plan"
        enterkeyhint="done"
        autocomplete="off"
        class="min-w-0 flex-1 rounded-lg border border-gray-300 px-3 py-2 text-base"
        placeholder="Bv. Quiz, Film, Etentje…"
      />
      <input
        v-model="time"
        type="time"
        aria-label="Tijd (optioneel)"
        class="w-28 shrink-0 rounded-lg border border-gray-300 px-2 py-2 text-base"
      />
      <button type="submit" class="rounded-lg bg-gray-900 px-4 py-2 font-semibold text-white">
        Voeg toe
      </button>
      <PersonPicker v-model="personId" class="w-full" />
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
