<script lang="ts">
/** Where the highlight was on the page being left; only set while pages swap */
let leftFrom: number | null = null
</script>

<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { RouterLink } from 'vue-router'
import { prefersReducedMotion } from '@/lib/swipe'
import AppIcon from './AppIcon.vue'

/**
 * The app's main navigation: a floating iOS-style tab bar, one tab per part of the app.
 * A new feature gets its route in router/index.ts and a line here, and its view ends with
 * `<TabBar />`. The slot holds the view's main action: a round button on the right.
 */
const tabs = [
  { route: 'home', label: 'Kalender', icon: 'calendar' },
  { route: 'account', label: 'Account', icon: 'person' },
] as const

/*
 * Every page has its own TabBar, so the highlight can't simply move between tabs: the new
 * bar starts it where the old one was. Measured on screen, so switching again halfway
 * continues from there.
 */
const nav = ref<HTMLElement>()
const highlight = () => nav.value?.querySelector('[aria-current="page"] .highlight')

onBeforeUnmount(() => {
  leftFrom = highlight()?.getBoundingClientRect().left ?? null
  // The next page mounts right away; a bar that shows up later shouldn't slide
  setTimeout(() => (leftFrom = null))
})

onMounted(() => {
  const el = highlight()
  if (!el || leftFrom === null) return
  const dx = leftFrom - el.getBoundingClientRect().left
  const timing = { duration: 350, easing: 'cubic-bezier(0.2, 0.8, 0.2, 1)' }
  if (Math.abs(dx) < 1) return
  if (!prefersReducedMotion())
    el.animate([{ translate: `${dx}px 0` }, { translate: '0 0' }], timing)
  el.closest('a')?.animate([{ color: 'rgb(0 0 0 / 0.65)' }, { color: 'black' }], timing)
})
</script>

<template>
  <!-- The bar itself lets taps through: only what floats in it can be touched -->
  <div
    class="pointer-events-none grid grid-cols-[1fr_auto_1fr] items-center gap-2 px-3 pt-2 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:px-4"
  >
    <nav
      ref="nav"
      aria-label="Hoofdnavigatie"
      class="tab-bar glass bg-white/88 pointer-events-auto col-start-2 min-w-0 rounded-full p-1"
    >
      <ul class="grid auto-cols-fr grid-flow-col" role="list">
        <li v-for="tab in tabs" :key="tab.route" class="min-w-0">
          <RouterLink
            :to="{ name: tab.route }"
            class="tab group relative flex min-h-12 min-w-20 flex-col items-center justify-center gap-0.5 rounded-full px-3 text-black/65 aria-[current=page]:text-black"
          >
            <span
              class="highlight absolute inset-0 rounded-full bg-black/[0.07] not-group-aria-[current=page]:hidden"
              aria-hidden="true"
            />
            <AppIcon :name="tab.icon" class="size-6 shrink-0" />
            <span class="max-w-full truncate text-[11px] leading-tight font-semibold">{{
              tab.label
            }}</span>
          </RouterLink>
        </li>
      </ul>
    </nav>
    <div class="pointer-events-auto col-start-3 justify-self-end empty:hidden"><slot /></div>
  </div>
</template>

<style scoped>
/* Press feedback, like the buttons (main.css only covers <button>) */
@media (prefers-reduced-motion: no-preference) {
  .tab {
    transition: scale 120ms ease-out;
  }
  .tab:active {
    scale: 0.95;
  }
}
</style>
