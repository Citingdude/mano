<script setup lang="ts">
import { useId } from 'vue'
import { PEOPLE } from '@/lib/people'
import PersonAvatar from './PersonAvatar.vue'

/** Person id, or '' for a shared plan */
const model = defineModel<string>({ required: true })
const name = useId()
const options = [
  { id: '', label: 'Samen', person: undefined },
  ...PEOPLE.map((p) => ({ id: p.id, label: p.name, person: p })),
]
</script>

<template>
  <fieldset class="flex flex-wrap gap-2">
    <legend class="sr-only">Voor wie</legend>
    <label
      v-for="o in options"
      :key="o.id"
      class="flex min-h-11 cursor-pointer items-center gap-1.5 rounded-full border-2 border-gray-200 bg-white pr-3 text-sm has-checked:border-gray-900 has-focus-visible:outline-2 has-focus-visible:outline-offset-2"
      :class="o.person ? 'pl-1.5' : 'pl-3'"
    >
      <input v-model="model" type="radio" class="sr-only" :name="name" :value="o.id" />
      <PersonAvatar v-if="o.person" :person="o.person" class="size-7 text-xs" />
      {{ o.label }}
    </label>
  </fieldset>
</template>
