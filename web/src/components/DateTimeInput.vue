<script setup lang="ts">
/**
 * Native date or time input with a visible placeholder. They ignore the
 * placeholder attribute (iOS shows an empty box, desktop shows --:--), so an
 * overlay stands in while the field is empty and not being edited.
 */
defineOptions({ inheritAttrs: false })
const model = defineModel<string>({ default: '' })
defineProps<{ type: 'date' | 'time' | 'datetime-local'; placeholder?: string }>()
</script>

<template>
  <span class="relative inline-grid">
    <input
      v-model="model"
      :type="type"
      v-bind="$attrs"
      class="field min-h-9 rounded-lg bg-canvas px-3 text-base tabular-nums"
      :class="[type === 'datetime-local' ? 'w-56' : 'w-40', { empty: !model && placeholder }]"
    />
    <span
      v-if="!model && placeholder"
      class="placeholder pointer-events-none absolute inset-y-0 left-3 flex items-center text-base text-gray-500"
      aria-hidden="true"
    >
      {{ placeholder }}
    </span>
  </span>
</template>

<style scoped>
/* Hide the browser's empty --:-- while the placeholder shows */
.field.empty:not(:focus) {
  color: transparent;
}
.field.empty:not(:focus)::-webkit-datetime-edit {
  color: transparent;
}
.field:focus + .placeholder {
  display: none;
}
</style>
