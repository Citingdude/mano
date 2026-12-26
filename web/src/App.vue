<script setup lang="ts">
import { onUnmounted, watch } from 'vue'
import { RouterView, useRoute, useRouter } from 'vue-router'
import { useAuthStore } from '@/stores/auth'
import { useCalendarStore } from '@/stores/calendar'
import { usePeopleStore } from '@/stores/people'
import { usePushStore } from '@/stores/push'
import { useSyncStore } from '@/stores/sync'
import { useTasksStore } from '@/stores/tasks'
import RefusedNotice from '@/components/RefusedNotice.vue'
import TabBar from '@/components/TabBar.vue'
import UpdateBanner from '@/components/UpdateBanner.vue'

/** While the app is open, look for the other person's changes this often */
const REFRESH_MS = 60_000

const auth = useAuthStore()
const dataSync = useSyncStore()
const push = usePushStore()
const route = useRoute()
const router = useRouter()

// Creating them registers them with the sync store, so every part of the app stays up to
// date, whichever page is open
useCalendarStore()
useTasksStore()
usePeopleStore()

// The session can end while the app is open: logged out, run out, or the background
// check at startup found it gone. Then go to the login page.
watch(
  () => auth.user,
  (user) => {
    if (!user && !route.meta.public) {
      router.replace({ name: 'login' })
    }
  },
)

// Logged in: load everything. (Logging out via the menu forgets it on this device; a
// session that merely ran out keeps unsent changes, to send after logging in again.)
watch(
  () => auth.user?.id,
  (id) => {
    if (!id) return
    void dataSync.refresh()
    void push.sync()
  },
  { immediate: true },
)

/** Sends waiting changes and loads the other person's. A 401 makes the store re-check the session. */
function sync() {
  if (auth.user && document.visibilityState === 'visible') void dataSync.refresh()
}

// Coming back to the app (switching apps on the phone): also check (and extend) the session
function onVisible() {
  if (document.visibilityState !== 'visible' || !auth.user) return
  void auth.check()
  sync()
}

// A tap on a notification while the app is open (public/push-sw.js)
function onWorkerMessage(e: MessageEvent) {
  if (e.data?.type === 'open' && typeof e.data.url === 'string') void router.push(e.data.url)
}

document.addEventListener('visibilitychange', onVisible)
navigator.serviceWorker?.addEventListener('message', onWorkerMessage)
window.addEventListener('online', sync)
const timer = setInterval(sync, REFRESH_MS)

onUnmounted(() => {
  document.removeEventListener('visibilitychange', onVisible)
  navigator.serviceWorker?.removeEventListener('message', onWorkerMessage)
  window.removeEventListener('online', sync)
  clearInterval(timer)
})
</script>

<template>
  <!-- With tabs: the page fills the screen and scrolls inside, under the floating tab bar -->
  <div :class="route.meta.tabs && 'flex h-dvh flex-col'">
    <RouterView />
    <TabBar v-if="route.meta.tabs" />
  </div>
  <RefusedNotice />
  <UpdateBanner />
</template>
