<script setup lang="ts">
import { computed, ref } from 'vue'
import { fromLocalInput, toLocalInput } from '@/lib/tasks'
import type { Task } from '@/lib/types'
import { usePushStore } from '@/stores/push'
import { useTasksStore } from '@/stores/tasks'
import BottomSheet from './BottomSheet.vue'
import DateTimeInput from './DateTimeInput.vue'
import NotificationSwitch from './NotificationSwitch.vue'
import PersonPicker from './PersonPicker.vue'

/** Adds a task, or edits one */
const props = defineProps<{ task?: Task }>()
const emit = defineEmits<{ close: []; removed: [task: Task] }>()
const store = useTasksStore()
const push = usePushStore()
const sheet = ref<InstanceType<typeof BottomSheet>>()

/** The task as it was when the sheet opened: a refresh may change it meanwhile */
const opened = props.task

const title = ref(opened?.title ?? '')
const date = ref(opened?.date ?? '')
const personId = ref(opened?.personId ?? '')
const openedReminder = opened?.remindAt === undefined ? '' : toLocalInput(opened.remindAt)
const reminder = ref(openedReminder)

/** Newly set to a moment that's already gone: nothing would be sent */
const past = computed(
  () =>
    reminder.value !== openedReminder &&
    (fromLocalInput(reminder.value) ?? Infinity) * 1000 <= Date.now(),
)

/** Asked for here, where it's clear what notifications are for. Stays once shown. */
const pushWasOff = push.state !== 'on'

function save() {
  const fields = {
    title: title.value,
    date: date.value,
    personId: personId.value,
    // Untouched: keep the exact moment, so the server doesn't take it for a new reminder
    remindAt: reminder.value === openedReminder ? opened?.remindAt : fromLocalInput(reminder.value),
  }
  if (opened) store.updateTask(opened.id, fields)
  else store.addTask(fields)
  sheet.value?.close()
}

function remove() {
  if (!opened) return
  store.removeTask(opened.id)
  emit('removed', opened)
  sheet.value?.close()
}
</script>

<template>
  <BottomSheet ref="sheet" :title="opened ? 'Taak bewerken' : 'Nieuwe taak'" @close="emit('close')">
    <form class="grid gap-4" @submit.prevent="save">
      <div>
        <div class="overflow-hidden rounded-xl bg-white">
          <input
            v-model="title"
            required
            maxlength="200"
            aria-label="Taak"
            enterkeyhint="done"
            autocomplete="off"
            class="min-h-12 w-full bg-transparent px-4 text-base outline-none placeholder:text-gray-400"
            placeholder="Bv. Vuilnis buitenzetten, Cadeau kopen…"
          />
          <label class="ml-4 flex min-h-12 items-center border-t border-separator pr-2">
            <span class="flex-1">Tegen</span>
            <DateTimeInput v-model="date" type="date" placeholder="Geen datum" />
          </label>
          <label class="ml-4 flex min-h-12 items-center border-t border-separator pr-2">
            <span class="flex-1">Herinnering</span>
            <DateTimeInput v-model="reminder" type="datetime-local" placeholder="Geen" />
          </label>
        </div>
        <p role="status" class="px-4 text-[13px] text-amber-700" :class="past && 'mt-1.5'">
          {{ past ? 'Dit tijdstip is al voorbij: er komt geen melding.' : '' }}
        </p>
      </div>

      <NotificationSwitch v-if="reminder && pushWasOff" />

      <div>
        <p class="mb-1.5 px-4 text-[13px] text-secondary uppercase">Voor wie</p>
        <PersonPicker v-model="personId" />
      </div>

      <div class="mt-1 flex flex-col gap-2">
        <button
          type="submit"
          class="min-h-12 rounded-full bg-black px-4 font-semibold text-white active:bg-gray-800"
        >
          {{ opened ? 'Bewaar' : 'Voeg toe' }}
        </button>
        <button
          v-if="opened"
          type="button"
          class="min-h-12 rounded-full bg-white px-4 font-semibold text-danger active:bg-red-50"
          @click="remove"
        >
          Verwijder taak
        </button>
      </div>
    </form>
  </BottomSheet>
</template>
