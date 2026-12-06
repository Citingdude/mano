<script setup lang="ts">
import { computed, ref } from 'vue'

const weekdays = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
const current = ref(new Date())

const monthLabel = computed(() =>
  current.value.toLocaleDateString(undefined, { month: 'long', year: 'numeric' }),
)

// Days to render, starting on the Monday on or before the 1st
const days = computed(() => {
  const year = current.value.getFullYear()
  const month = current.value.getMonth()
  const first = new Date(year, month, 1)
  const offset = (first.getDay() + 6) % 7
  const start = new Date(year, month, 1 - offset)
  const today = new Date().toDateString()
  return Array.from({ length: 42 }, (_, i) => {
    const d = new Date(start.getFullYear(), start.getMonth(), start.getDate() + i)
    return {
      key: d.toISOString(),
      day: d.getDate(),
      inMonth: d.getMonth() === month,
      isToday: d.toDateString() === today,
    }
  })
})

function shift(months: number) {
  const d = current.value
  current.value = new Date(d.getFullYear(), d.getMonth() + months, 1)
}
</script>

<template>
  <main class="mx-auto flex min-h-dvh max-w-3xl flex-col p-3 sm:p-6">
    <header class="mb-3 flex items-center justify-between">
      <button class="rounded-lg px-3 py-1 text-xl hover:bg-gray-100" @click="shift(-1)">‹</button>
      <h1 class="text-lg font-semibold capitalize">{{ monthLabel }}</h1>
      <button class="rounded-lg px-3 py-1 text-xl hover:bg-gray-100" @click="shift(1)">›</button>
    </header>

    <div class="grid grid-cols-7 text-center text-xs font-medium text-gray-500">
      <div v-for="w in weekdays" :key="w" class="py-1">{{ w }}</div>
    </div>

    <div class="grid flex-1 grid-cols-7 grid-rows-6 gap-px overflow-hidden rounded-xl bg-gray-200">
      <div
        v-for="d in days"
        :key="d.key"
        class="min-h-16 bg-white p-1 text-sm"
        :class="{ 'text-gray-300': !d.inMonth }"
      >
        <span
          class="inline-flex size-6 items-center justify-center rounded-full"
          :class="{ 'bg-indigo-600 font-semibold text-white': d.isToday }"
          >{{ d.day }}</span
        >
      </div>
    </div>
  </main>
</template>
