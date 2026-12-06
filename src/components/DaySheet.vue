<script setup lang="ts">
import { computed, nextTick, onMounted, ref, useId } from 'vue'
import { useCalendarStore } from '@/stores/calendar'
import type { CalendarEvent } from '@/lib/types'
import { personById } from '@/lib/people'
import { shiftName } from '@/lib/shifts'
import PersonAvatar from './PersonAvatar.vue'
import PersonPicker from './PersonPicker.vue'
import { polyfillClosedBy } from '@/lib/dialog'
import { prefersReducedMotion } from '@/lib/swipe'

const props = defineProps<{
  date: string
  /** Focus the new-plan field on open */
  focusAdd?: boolean
  /** Open with this event in edit mode */
  editId?: string
}>()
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
  const e = props.editId && events.value.find((x) => x.id === props.editId)
  if (e) startEdit(e)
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

async function focusIn(selector: string) {
  await nextTick()
  list.value?.querySelector<HTMLElement>(selector)?.focus()
}

/** Closes the editor and returns focus to the event's edit button. */
function stopEdit() {
  const id = editingId.value
  editingId.value = null
  focusIn(`[data-edit="${id}"]`)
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

// Deleting is immediate, with an undo row in its place while the sheet is open
const removed = ref<CalendarEvent[]>([])

function remove() {
  const e = events.value.find((x) => x.id === editingId.value)
  if (!e) return
  editingId.value = null
  store.removeEvent(e.id)
  removed.value.push(e)
  focusIn(`[data-undo="${e.id}"]`)
}

function undo(e: CalendarEvent) {
  store.restoreEvent(e)
  removed.value = removed.value.filter((x) => x.id !== e.id)
  focusIn(`[data-edit="${e.id}"]`)
}

// Drag the handle or header down to close, like a native sheet
let dragStart: { y: number; t: number; id: number } | null = null
let dragY = 0

function onDragStart(e: PointerEvent) {
  if (e.pointerType === 'mouse' || (e.target as HTMLElement).closest('button')) return
  dragStart = { y: e.clientY, t: e.timeStamp, id: e.pointerId }
  dragY = 0
  ;(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
}

function onDragMove(e: PointerEvent) {
  if (!dragStart || e.pointerId !== dragStart.id || !dialog.value) return
  dragY = Math.max(0, e.clientY - dragStart.y)
  dialog.value.style.transition = 'none'
  dialog.value.style.translate = `0 ${dragY}px`
}

function onDragEnd(e: PointerEvent) {
  const d = dialog.value
  if (!dragStart || e.pointerId !== dragStart.id || !d) return
  const speed = dragY / Math.max(1, e.timeStamp - dragStart.t)
  dragStart = null
  d.style.transition = ''
  d.style.translate = ''
  if (dragY > d.offsetHeight / 3 || (dragY > 40 && speed > 0.5)) {
    if (prefersReducedMotion()) return d.close()
    d.animate([{ translate: `0 ${dragY}px` }, { translate: '0 100%' }], {
      duration: 180,
      easing: 'ease-in',
      fill: 'forwards',
    }).onfinish = () => d.close()
  } else if (dragY > 0) {
    d.animate([{ translate: `0 ${dragY}px` }, { translate: '0 0' }], {
      duration: 180,
      easing: 'ease-out',
    })
  }
}

const field = 'min-h-11 rounded-lg border border-gray-300 bg-white px-3 text-base'
</script>

<template>
  <!-- Native modal: Esc, back gesture, tap outside (closedby), focus trap and focus return -->
  <dialog
    ref="dialog"
    closedby="any"
    :aria-labelledby="titleId"
    class="sheet mx-auto mt-auto w-full max-w-lg overflow-y-auto rounded-t-2xl bg-white px-4 pb-[max(1rem,env(safe-area-inset-bottom))] shadow-xl"
    @close="emit('close')"
  >
    <div
      class="drag sticky top-0 z-10 -mx-4 bg-white px-4 pt-2 pb-2"
      @pointerdown="onDragStart"
      @pointermove="onDragMove"
      @pointerup="onDragEnd"
      @pointercancel="onDragEnd"
    >
      <div class="mx-auto mb-1 h-1.5 w-10 rounded-full bg-gray-300" aria-hidden="true" />
      <div class="flex items-center justify-between">
        <h1 :id="titleId" class="text-lg font-semibold first-letter:uppercase">{{ label }}</h1>
        <button
          type="button"
          class="-mr-2 grid size-11 place-items-center rounded-full text-xl text-gray-500 active:bg-gray-100"
          aria-label="Sluiten"
          @click="dialog?.close()"
        >
          <span aria-hidden="true">✕</span>
        </button>
      </div>
    </div>

    <h2 class="mb-1 text-xs font-semibold text-gray-500 uppercase">Plannen</h2>
    <ul ref="list" class="mb-3 divide-y divide-gray-100" role="list">
      <li v-for="e in events" :key="e.id">
        <form
          v-if="editingId === e.id"
          class="my-2 grid gap-2 rounded-xl bg-gray-50 p-3"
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
            :class="[field, 'w-full']"
          />
          <PersonPicker v-model="editPersonId" />
          <input
            v-model="editTime"
            type="time"
            aria-label="Tijd (optioneel)"
            :class="[field, 'w-32']"
          />
          <div class="mt-1 flex items-center gap-2">
            <button
              type="button"
              class="mr-auto min-h-11 rounded-lg px-3 font-semibold text-red-700 active:bg-red-50"
              @click="remove"
            >
              Verwijder
            </button>
            <button type="button" class="min-h-11 rounded-lg px-3 font-semibold" @click="stopEdit">
              Annuleer
            </button>
            <button
              type="submit"
              class="min-h-11 rounded-lg bg-gray-900 px-4 font-semibold text-white"
            >
              Bewaar
            </button>
          </div>
        </form>
        <button
          v-else
          type="button"
          class="flex min-h-12 w-full items-center gap-3 text-left active:bg-gray-50"
          :data-edit="e.id"
          :aria-label="`Bewerk ${describe(e)}`"
          @click="startEdit(e)"
        >
          <PersonAvatar
            v-if="personById(e.personId)"
            :person="personById(e.personId)!"
            class="size-7 text-xs"
          />
          <span
            v-else
            class="inline-flex size-7 shrink-0 items-center justify-center rounded-full bg-gray-200 text-xs"
            aria-hidden="true"
            >♥</span
          >
          <span class="min-w-0 flex-1 truncate">{{ e.title }}</span>
          <time v-if="e.time" class="text-sm text-gray-600 tabular-nums">{{ e.time }}</time>
          <span class="text-gray-400" aria-hidden="true">›</span>
        </button>
      </li>
      <li
        v-for="e in removed"
        :key="`removed-${e.id}`"
        class="flex min-h-12 items-center gap-2 text-sm text-gray-500"
      >
        <span class="min-w-0 flex-1 truncate">‘{{ e.title }}’ verwijderd</span>
        <button
          type="button"
          class="min-h-11 rounded-lg px-3 font-semibold text-gray-900 active:bg-gray-100"
          :data-undo="e.id"
          @click="undo(e)"
        >
          Ongedaan maken
        </button>
      </li>
      <li v-if="!events.length && !removed.length" class="py-2 text-sm text-gray-500">
        Nog niets gepland
      </li>
    </ul>

    <form class="mb-5 grid gap-2 rounded-xl bg-gray-50 p-3" @submit.prevent="add">
      <input
        v-model="title"
        required
        aria-label="Nieuw plan"
        enterkeyhint="done"
        autocomplete="off"
        :autofocus="focusAdd"
        :class="[field, 'w-full']"
        placeholder="Bv. Quiz, Film, Etentje…"
      />
      <PersonPicker v-model="personId" />
      <div class="flex gap-2">
        <input v-model="time" type="time" aria-label="Tijd (optioneel)" :class="[field, 'w-32']" />
        <button
          type="submit"
          class="min-h-11 flex-1 rounded-lg bg-gray-900 px-4 font-semibold text-white"
        >
          Voeg toe
        </button>
      </div>
    </form>

    <h2 class="mb-1 text-xs font-semibold text-gray-500 uppercase">Shift</h2>
    <div class="grid grid-cols-3 gap-2" role="group" aria-label="Shift">
      <button
        v-for="t in store.shiftTypes"
        :key="t.id"
        type="button"
        class="relative flex min-h-14 flex-col items-center justify-center rounded-lg border-2 px-1 py-1 text-center leading-tight"
        :class="current === t.id ? 'border-gray-900' : 'border-transparent'"
        :style="{ backgroundColor: t.bg, color: t.fg }"
        :aria-label="shiftName(t)"
        :aria-pressed="current === t.id"
        @click="store.setShift(date, current === t.id ? null : t.id)"
      >
        <span
          v-if="current === t.id"
          class="absolute top-0.5 right-1 text-xs font-bold"
          aria-hidden="true"
          >✓</span
        >
        <span class="font-bold">{{ t.code }}</span>
        <span class="max-w-full truncate text-xs">{{ t.label }}</span>
        <span v-if="t.hours" class="text-[11px] opacity-80">{{ t.hours }}</span>
      </button>
    </div>
  </dialog>
</template>

<style scoped>
.sheet {
  /* Sit above the on-screen keyboard (see lib/keyboard.ts) */
  margin-bottom: var(--keyboard-inset, 0px);
  max-height: calc(90dvh - var(--keyboard-inset, 0px));
}
.sheet::backdrop {
  background-color: rgb(0 0 0 / 0.3);
}
.drag {
  touch-action: none;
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
