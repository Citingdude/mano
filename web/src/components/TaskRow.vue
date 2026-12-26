<script setup lang="ts">
import { computed } from 'vue'
import { TOGETHER } from '@/lib/people'
import { dayLabel, reminderLabel, taskDay } from '@/lib/tasks'
import { today } from '@/lib/today'
import type { Task } from '@/lib/types'
import { usePeopleStore } from '@/stores/people'
import AppIcon from './AppIcon.vue'
import PersonAvatar from './PersonAvatar.vue'

const props = defineProps<{ task: Task }>()
const emit = defineEmits<{ toggle: []; edit: [] }>()
const people = usePeopleStore()

const done = computed(() => props.task.doneAt !== undefined)
const person = computed(() => people.personById(props.task.personId) ?? TOGETHER)
const day = computed(() => taskDay(props.task))
const late = computed(() => !done.value && !!day.value && day.value < today.value)
const reminder = computed(() => reminderLabel(props.task, today.value))
</script>

<template>
  <li class="row flex items-stretch">
    <!-- The label makes the whole left side of the row a touch target -->
    <label class="grid w-13 shrink-0 cursor-pointer place-items-center">
      <input
        type="checkbox"
        class="check"
        :checked="done"
        :aria-label="`${task.title} afgewerkt`"
        @change="emit('toggle')"
      />
    </label>
    <button
      type="button"
      class="line flex min-h-14 min-w-0 flex-1 items-center gap-3 py-2 pr-4 text-left active:bg-black/5"
      @click="emit('edit')"
    >
      <span class="min-w-0 flex-1">
        <span class="line-clamp-2 break-words" :class="done && 'text-secondary line-through'">{{
          task.title
        }}</span>
        <span v-if="day" class="flex items-center gap-2 text-sm text-secondary">
          <span class="first-letter:uppercase" :class="late && 'font-medium text-red-700'">{{
            dayLabel(day, today)
          }}</span>
          <span v-if="reminder" class="flex items-center gap-1">
            <AppIcon name="bell" class="size-3.5" />
            <span class="sr-only">Herinnering:</span>
            {{ reminder }}
          </span>
        </span>
      </span>
      <PersonAvatar :person="person" class="size-6 text-[11px]" />
      <span class="sr-only">{{ person.name }}</span>
    </button>
  </li>
</template>

<style scoped>
.row + .row .line {
  border-top: 1px solid var(--color-separator);
}

/* A round checkbox, like iOS Reminders */
.check {
  appearance: none;
  display: grid;
  width: 1.5rem;
  height: 1.5rem;
  place-items: center;
  border: 1.5px solid rgb(60 60 67 / 0.5);
  border-radius: 999px;
  cursor: pointer;
}
.check:checked {
  border-color: #000;
  background-color: #000;
}
.check:checked::after {
  content: '';
  width: 0.4rem;
  height: 0.7rem;
  margin-top: -0.15rem;
  border: solid white;
  border-width: 0 2px 2px 0;
  rotate: 45deg;
}
.check:focus-visible {
  outline: 2px solid black;
  outline-offset: 2px;
}
@media (forced-colors: active) {
  .check {
    appearance: auto;
  }
  .check::after {
    display: none;
  }
}
</style>
