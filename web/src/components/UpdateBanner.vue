<script setup lang="ts">
import { onBeforeUnmount, ref } from 'vue'
import { useRegisterSW } from 'virtual:pwa-register/vue'
import AppIcon from './AppIcon.vue'

/**
 * Registers the service worker and offers a new version of the app once one is deployed.
 *
 * Browsers only look for a new service worker when a page loads (or once a day), and an
 * installed app can stay open for days: so while it's open, look every CHECK_MS and when it
 * comes back to the foreground. A new version waits ("prompt" in vite.config.ts) until
 * "Bijwerken" activates it and reloads. Unsent changes survive that: the outbox is kept in
 * localStorage.
 */

/** How often to look for a new version while the app is open */
const CHECK_MS = 15 * 60_000
/** Coming back to the app looks again, but not more often than this */
const MIN_GAP_MS = 60_000

let registration: ServiceWorkerRegistration | undefined
let lastCheck = 0
let timer: ReturnType<typeof setInterval> | undefined

async function check() {
  if (!registration || registration.installing || !navigator.onLine) return
  if (Date.now() - lastCheck < MIN_GAP_MS) return
  lastCheck = Date.now()
  try {
    // Fetches sw.js past the HTTP cache; a changed one installs and then waits
    await registration.update()
  } catch {
    // Offline or the server is busy: the next check tries again
  }
}

function onVisible() {
  if (document.visibilityState === 'visible') void check()
}

const { needRefresh, updateServiceWorker } = useRegisterSW({
  onRegisteredSW(_url, reg) {
    registration = reg
    lastCheck = Date.now() // registering just looked
    timer = setInterval(check, CHECK_MS)
    document.addEventListener('visibilitychange', onVisible)
  },
})

onBeforeUnmount(() => {
  clearInterval(timer)
  document.removeEventListener('visibilitychange', onVisible)
})

/** "Later" hides it for now; the new version then starts the next time the app opens */
const dismissed = ref(false)
const updating = ref(false)

function update() {
  updating.value = true
  // Activates the waiting version, which reloads the page once it has taken over
  void updateServiceWorker()
}
</script>

<template>
  <div
    class="pointer-events-none fixed inset-x-0 top-[max(0.5rem,env(safe-area-inset-top))] z-40 flex justify-center px-3"
    aria-live="polite"
  >
    <Transition name="update">
      <div
        v-if="needRefresh && !dismissed"
        role="status"
        class="banner glass pointer-events-auto flex w-full max-w-md min-w-0 items-center gap-3 rounded-[1.375rem] py-2 pr-2 pl-2.5"
      >
        <span
          class="grid size-9 shrink-0 place-items-center rounded-full bg-indigo-500/12 text-indigo-600"
          aria-hidden="true"
        >
          <AppIcon name="refresh" class="size-[1.125rem]" />
        </span>
        <span class="min-w-0 flex-1 leading-tight">
          <span class="block text-[15px] font-semibold">Nieuwe versie beschikbaar</span>
          <span class="block truncate text-sm text-secondary">Laadt de app opnieuw</span>
        </span>
        <button
          type="button"
          class="min-h-10 shrink-0 rounded-full px-3 text-sm font-semibold text-secondary active:bg-black/5"
          :disabled="updating"
          @click="dismissed = true"
        >
          Later
        </button>
        <button
          type="button"
          class="min-h-10 shrink-0 rounded-full bg-black px-4 text-sm font-semibold text-white active:bg-gray-800 disabled:opacity-60"
          :disabled="updating"
          @click="update"
        >
          {{ updating ? 'Bijwerken…' : 'Bijwerken' }}
        </button>
      </div>
    </Transition>
  </div>
</template>

<style scoped>
.banner {
  /* As solid as the undo banner: it sits on top of busy content */
  background-color: rgb(255 255 255 / 0.92);
}
.update-enter-active {
  transition:
    opacity 0.2s ease-out,
    translate 0.4s cubic-bezier(0.34, 1.3, 0.64, 1);
}
.update-leave-active {
  transition:
    opacity 0.18s ease-in,
    translate 0.2s ease-in;
}
.update-enter-from,
.update-leave-to {
  opacity: 0;
  @media (prefers-reduced-motion: no-preference) {
    translate: 0 -120%;
  }
}
</style>
