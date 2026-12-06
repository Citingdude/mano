<script setup lang="ts">
/**
 * Native time input with a visible placeholder. type="time" ignores the
 * placeholder attribute (iOS shows an empty box, desktop shows --:--), so an
 * overlay stands in while the field is empty and not being edited.
 */
defineOptions({ inheritAttrs: false })
const model = defineModel<string>({ default: '' })
defineProps<{ placeholder?: string }>()
</script>

<template>
  <span class="relative inline-grid justify-self-start">
    <input
      v-model="model"
      type="time"
      v-bind="$attrs"
      class="time min-h-11 w-32 rounded-lg border border-gray-300 bg-white px-3 text-base"
      :class="{ empty: !model }"
    />
    <span
      v-if="!model"
      class="placeholder pointer-events-none absolute inset-y-0 left-3 flex items-center text-base text-gray-400"
      aria-hidden="true"
    >
      {{ placeholder ?? 'Tijd' }}
    </span>
  </span>
</template>

<style scoped>
/* Hide the browser's empty --:-- while the placeholder shows */
.time.empty:not(:focus) {
  color: transparent;
}
.time.empty:not(:focus)::-webkit-datetime-edit {
  color: transparent;
}
.time:focus + .placeholder {
  display: none;
}
</style>
