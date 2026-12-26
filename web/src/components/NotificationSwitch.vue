<script setup lang="ts">
import { computed, ref, useId } from 'vue'
import { usePushStore } from '@/stores/push'

/** Turns notifications on or off for this device */
const push = usePushStore()
const hintId = useId()
const failed = ref(false)

const hint = computed(() => {
  if (failed.value) return 'Dat lukte niet. Controleer je verbinding en probeer het opnieuw.'
  switch (push.state) {
    case 'on':
      return 'Je krijgt herinneringen op dit toestel, ook als de app dicht is.'
    case 'blocked':
      return 'Meldingen zijn geblokkeerd. Sta ze voor Mano toe in de instellingen van je toestel of browser.'
    case 'install':
      return 'Zet Mano eerst op je beginscherm (Deel → Zet op beginscherm) en open de app daar.'
    case 'unsupported':
      return 'Deze browser ondersteunt geen meldingen.'
    default:
      return 'Zet dit aan om herinneringen op dit toestel te krijgen.'
  }
})

async function toggle() {
  if (push.busy) return
  failed.value = false
  failed.value = !(await (push.state === 'on' ? push.disable() : push.enable()))
}
</script>

<template>
  <div>
    <label
      class="flex min-h-12 items-center justify-between gap-3 rounded-xl bg-white px-4"
      :class="push.busy && 'opacity-60'"
    >
      Meldingen op dit toestel
      <!-- .prevent: it only moves once turning on or off worked -->
      <input
        type="checkbox"
        class="switch"
        :checked="push.state === 'on'"
        :disabled="push.state !== 'on' && push.state !== 'off'"
        :aria-describedby="hintId"
        @click.prevent="toggle"
      />
    </label>
    <p
      :id="hintId"
      role="status"
      class="mt-1.5 px-4 text-[13px]"
      :class="failed ? 'text-danger' : 'text-secondary'"
    >
      {{ hint }}
    </p>
  </div>
</template>
