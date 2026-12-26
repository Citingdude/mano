<script setup lang="ts">
import { ref, watch } from 'vue'
import { useSyncStore } from '@/stores/sync'
import ToastArea from './ToastArea.vue'
import UndoToast from './UndoToast.vue'

/** Says so when the server refused changes (they were dropped, and the data reloaded) */
const sync = useSyncStore()
const count = ref(0)

watch(
  () => sync.refusedCount,
  (refused) => {
    if (!refused) return
    count.value += refused
    sync.refusedCount = 0
  },
  { immediate: true },
)
</script>

<template>
  <ToastArea>
    <UndoToast
      v-if="count"
      title="Niet opgeslagen"
      :detail="`${
        count === 1
          ? 'De server weigerde een wijziging.'
          : `De server weigerde ${count} wijzigingen.`
      } Je ziet nu wat er wel bewaard is.`"
      tone="warning"
      :undo="false"
      :duration="8000"
      @dismiss="count = 0"
    />
  </ToastArea>
</template>
