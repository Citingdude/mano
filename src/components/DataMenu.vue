<script setup lang="ts">
import { ref } from 'vue'
import { exportBackup, readBackup } from '@/lib/backup'
import { useCalendarStore } from '@/stores/calendar'

const store = useCalendarStore()
const open = ref(false)
const fileInput = ref<HTMLInputElement>()

async function onExport() {
  open.value = false
  await exportBackup(store.snapshot())
}

function onImportClick() {
  open.value = false
  fileInput.value?.click()
}

async function onFile(e: Event) {
  const input = e.target as HTMLInputElement
  const file = input.files?.[0]
  input.value = ''
  if (!file) return

  const data = await readBackup(file)
  if (!data) {
    alert('Dit bestand is geen geldige Mano-export.')
    return
  }
  const ok = confirm(
    `${Object.keys(data.shifts).length} shifts en ${data.events.length} plannen samenvoegen met je huidige kalender?\n\n` +
      'Bij dezelfde dag wint de shift uit het bestand. Er wordt niets verwijderd.',
  )
  if (ok) store.mergeData(data)
}
</script>

<template>
  <div class="relative">
    <button
      type="button"
      class="rounded-lg px-3 py-1 text-2xl leading-none text-gray-600 hover:bg-gray-100"
      aria-label="Menu"
      @click="open = !open"
    >
      ⋯
    </button>
    <div v-if="open" class="fixed inset-0 z-20" @click="open = false" />
    <div
      v-if="open"
      class="absolute right-0 z-30 mt-1 w-52 overflow-hidden rounded-xl border border-gray-200 bg-white shadow-lg"
    >
      <button
        type="button"
        class="block w-full px-4 py-3 text-left hover:bg-gray-50"
        @click="onExport"
      >
        Exporteren
        <span class="block text-xs text-gray-500">Bewaar of deel als bestand</span>
      </button>
      <button
        type="button"
        class="block w-full border-t border-gray-100 px-4 py-3 text-left hover:bg-gray-50"
        @click="onImportClick"
      >
        Importeren
        <span class="block text-xs text-gray-500">Voeg een export samen</span>
      </button>
    </div>
    <input
      ref="fileInput"
      type="file"
      accept="application/json,.json"
      class="hidden"
      @change="onFile"
    />
  </div>
</template>
