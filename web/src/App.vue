<script setup lang="ts">
import { onUnmounted, watch } from 'vue'
import { RouterView, useRoute, useRouter } from 'vue-router'
import { useAuthStore } from '@/stores/auth'
import { useCalendarStore } from '@/stores/calendar'
import UpdateBanner from '@/components/UpdateBanner.vue'

/** While the app is open, look for the other person's changes this often */
const REFRESH_MS = 60_000

const auth = useAuthStore()
const calendar = useCalendarStore()
const route = useRoute()
const router = useRouter()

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

// Logged in: load the calendar. (Logging out via the menu forgets it on this device; a
// session that merely ran out keeps unsent changes, to send after logging in again.)
watch(
  () => auth.user?.id,
  (id) => {
    if (id) void calendar.refresh()
  },
  { immediate: true },
)

/** Sends waiting changes and loads the other person's. A 401 makes the store re-check the session. */
function sync() {
  if (auth.user && document.visibilityState === 'visible') void calendar.refresh()
}

// Coming back to the app (switching apps on the phone): also check (and extend) the session
function onVisible() {
  if (document.visibilityState !== 'visible' || !auth.user) return
  void auth.check()
  sync()
}

document.addEventListener('visibilitychange', onVisible)
window.addEventListener('online', sync)
const timer = setInterval(sync, REFRESH_MS)

onUnmounted(() => {
  document.removeEventListener('visibilitychange', onVisible)
  window.removeEventListener('online', sync)
  clearInterval(timer)
})
</script>

<template>
  <RouterView />
  <UpdateBanner />
</template>
