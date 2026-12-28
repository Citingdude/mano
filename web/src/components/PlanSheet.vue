<script setup lang="ts">
import { computed, nextTick, ref, useId, watch } from 'vue'
import { useCalendarStore } from '@/stores/calendar'
import { formatDays } from '@/lib/date'
import {
  addDays,
  daysBetween,
  MAX_DAYS,
  moveOccurrence,
  occurrenceOn,
  REPEAT_LABELS,
  type Repeat,
} from '@/lib/recurrence'
import type { CalendarEvent } from '@/lib/types'
import AppIcon from './AppIcon.vue'
import BottomSheet from './BottomSheet.vue'
import DateTimeInput from './DateTimeInput.vue'
import PersonPicker from './PersonPicker.vue'

/** Adds a plan, or edits one (eventId); `date` is the day it was opened from */
const props = defineProps<{ date: string; eventId?: string }>()
const emit = defineEmits<{
  close: []
  /** `start`: only that time of a repeating plan was removed */
  removed: [event: CalendarEvent, start?: string]
  /** Saved, and no longer on the day the sheet was opened from: where it is now */
  moved: [date: string]
}>()
const store = useCalendarStore()
const sheet = ref<InstanceType<typeof BottomSheet>>()
const errorId = useId()

const existing = computed(() =>
  props.eventId ? store.events.find((e) => e.id === props.eventId) : undefined,
)
/** The plan as it was when the sheet opened: a refresh may change `existing` meanwhile */
const opened = existing.value
/** The first day of the time that was tapped */
const start = (opened && occurrenceOn(opened, props.date)) ?? props.date
const repeats = !!opened?.repeat

/** For a repeating plan: change only the time that was tapped, or all of them */
const scope = ref<'one' | 'all'>(repeats ? 'one' : 'all')
const scopes = [
  { id: 'one', label: 'Alleen deze keer' },
  { id: 'all', label: 'Alle keren' },
] as const
const onlyThis = computed(() => scope.value === 'one')

const title = ref(opened?.title ?? '')
const time = ref(opened?.time ?? '')
const personId = ref(opened?.personId ?? '')
const repeat = ref<Repeat | ''>(opened?.repeat ?? '')
const repeatUntil = ref(opened?.repeatUntil ?? '')

const startDate = ref(start)
/** Days after the first; kept rather than the end date, so moving the start moves the end */
const openedLength = opened ? daysBetween(opened.date, opened.endDate ?? opened.date) : 0
const length = ref(openedLength)
const endDate = computed({
  get: () => (startDate.value ? addDays(startDate.value, length.value) : ''),
  set: (end) => {
    if (end && startDate.value) length.value = daysBetween(startDate.value, end)
  },
})
// All of them: the dates are those of the first time
watch(scope, () => {
  startDate.value = onlyThis.value || !opened ? start : opened.date
  length.value = openedLength
})

/**
 * The dates and the repeat stay behind a row, so a plain plan on the tapped day is quick to
 * add. A plan that already uses them shows them straight away.
 */
const showDays = ref(repeats || openedLength > 0)
const daysGroup = ref<HTMLElement>()
async function openDays() {
  showDays.value = true
  await nextTick()
  // The row that had focus is gone: go on from the fields that replace it
  daysGroup.value?.focus()
}

/** Follows the date fields; the end only counts once it's a valid one */
const dayLabel = computed(() =>
  startDate.value
    ? formatDays(startDate.value, length.value > 0 ? endDate.value : startDate.value)
    : 'Kies een datum',
)

const tooLong = computed(() =>
  !onlyThis.value && repeat.value && length.value >= MAX_DAYS[repeat.value]
    ? `Een plan dat ${REPEAT_LABELS[repeat.value].toLowerCase()} terugkomt, mag hoogstens ${MAX_DAYS[repeat.value]} dagen duren.`
    : '',
)

function save() {
  if (tooLong.value) return
  const fields = {
    title: title.value,
    time: time.value,
    personId: personId.value,
    date: startDate.value,
    endDate: endDate.value,
    ...(onlyThis.value ? {} : { repeat: repeat.value, repeatUntil: repeatUntil.value }),
  }
  if (!existing.value) store.addEvent(fields)
  else if (onlyThis.value) store.updateOccurrence(existing.value.id, start, fields)
  else store.updateEvent(existing.value.id, fields)

  const saved = { ...fields, repeat: fields.repeat || undefined }
  if (!occurrenceOn(saved, props.date)) {
    // Every time moved: follow the one that was tapped
    emit('moved', (opened && moveOccurrence(opened, saved, start)) ?? startDate.value)
  }
  sheet.value?.close()
}

function remove() {
  const e = existing.value
  if (!e) return
  if (onlyThis.value) {
    store.skipOccurrence(e.id, start)
    emit('removed', e, start)
  } else {
    store.removeEvent(e.id)
    emit('removed', e)
  }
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
      <fieldset
        v-if="repeats"
        class="grid auto-cols-fr grid-flow-col gap-0.5 rounded-xl bg-black/[0.06] p-0.5"
      >
        <legend class="sr-only">Wat wil je wijzigen?</legend>
        <label
          v-for="s in scopes"
          :key="s.id"
          class="flex min-h-10 cursor-pointer items-center justify-center rounded-[0.625rem] px-2 text-sm font-medium transition-[background-color,box-shadow] duration-150 has-checked:bg-white has-checked:font-semibold has-checked:shadow-[0_1px_4px_rgb(0_0_0/0.12)] has-focus-visible:outline-2 has-focus-visible:outline-offset-1"
        >
          <input v-model="scope" type="radio" name="scope" class="sr-only" :value="s.id" />
          {{ s.label }}
        </label>
      </fieldset>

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
          <DateTimeInput v-model="time" type="time" placeholder="Hele dag" />
        </label>
      </div>

      <button
        v-if="!showDays"
        type="button"
        class="flex min-h-12 items-center gap-2 rounded-xl bg-white pr-3 pl-4 text-left active:bg-gray-100"
        @click="openDays"
      >
        <span class="flex-1">{{
          existing ? 'Datum of herhaling wijzigen' : 'Meerdere dagen of herhalen'
        }}</span>
        <AppIcon name="chevron-right" class="size-4 shrink-0 text-secondary" />
      </button>
      <div
        v-else
        ref="daysGroup"
        role="group"
        aria-label="Datum en herhaling"
        tabindex="-1"
        class="outline-none"
      >
        <div class="overflow-hidden rounded-xl bg-white">
          <label class="ml-4 flex min-h-12 items-center pr-2">
            <span class="flex-1">Begint</span>
            <DateTimeInput v-model="startDate" type="date" required />
          </label>
          <label class="ml-4 flex min-h-12 items-center border-t border-separator pr-2">
            <span class="flex-1">Eindigt</span>
            <DateTimeInput
              v-model="endDate"
              type="date"
              required
              :min="startDate"
              :aria-invalid="!!tooLong || undefined"
              :aria-describedby="tooLong ? errorId : undefined"
            />
          </label>
          <label
            v-if="!onlyThis"
            class="ml-4 flex min-h-12 items-center border-t border-separator pr-2"
          >
            <span class="flex-1">Herhaalt</span>
            <select v-model="repeat" class="min-h-9 w-40 rounded-lg bg-canvas px-2 text-base">
              <option value="">Nooit</option>
              <option v-for="(label, id) in REPEAT_LABELS" :key="id" :value="id">
                {{ label }}
              </option>
            </select>
          </label>
          <label
            v-if="!onlyThis && repeat"
            class="ml-4 flex min-h-12 items-center border-t border-separator pr-2"
          >
            <span class="flex-1">Tot en met</span>
            <DateTimeInput
              v-model="repeatUntil"
              type="date"
              placeholder="Altijd"
              :min="startDate"
            />
          </label>
        </div>
        <p :id="errorId" role="alert" class="px-4 text-sm text-danger" :class="tooLong && 'mt-1.5'">
          {{ tooLong }}
        </p>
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
          {{
            !repeats ? 'Verwijder plan' : onlyThis ? 'Verwijder deze keer' : 'Verwijder alle keren'
          }}
        </button>
      </div>
    </form>
  </BottomSheet>
</template>
