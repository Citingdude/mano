<script setup lang="ts">
import { computed, useId } from 'vue'
import { TOGETHER } from '@/lib/people'
import { usePeopleStore } from '@/stores/people'
import PersonAvatar from './PersonAvatar.vue'

/** Person id, or '' for a shared plan or task */
const model = defineModel<string>({ required: true })
const name = useId()
const store = usePeopleStore()
const options = computed(() => [
  { id: '', label: TOGETHER.name, person: TOGETHER },
  ...store.people.map((p) => ({ id: p.id, label: p.name, person: p })),
])
</script>

<template>
  <!-- An iOS segmented control: a grey track, the choice on a raised white segment -->
  <fieldset class="grid auto-cols-fr grid-flow-col gap-0.5 rounded-xl bg-black/[0.06] p-0.5">
    <legend class="sr-only">Voor wie</legend>
    <label
      v-for="o in options"
      :key="o.id"
      class="flex min-h-11 cursor-pointer items-center justify-center gap-1.5 rounded-[0.625rem] px-2 text-sm font-medium transition-[background-color,box-shadow] duration-150 has-checked:bg-white has-checked:font-semibold has-checked:shadow-[0_1px_4px_rgb(0_0_0/0.12)] has-focus-visible:outline-2 has-focus-visible:outline-offset-1"
    >
      <input v-model="model" type="radio" class="sr-only" :name="name" :value="o.id" />
      <PersonAvatar v-if="o.person" :person="o.person" class="size-6 text-[11px]" />
      <span class="truncate">{{ o.label }}</span>
    </label>
  </fieldset>
</template>
