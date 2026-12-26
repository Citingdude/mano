<script setup lang="ts">
import { computed } from 'vue'
import { RouterLink, useRoute } from 'vue-router'
import { prefersReducedMotion } from '@/lib/swipe'
import AppIcon from './AppIcon.vue'

/**
 * The parts of the app, in a floating glass capsule like the iOS tab bar. Pages scroll
 * underneath: they keep `--tab-bar-space` (main.css) free at the bottom.
 *
 * It only switches between parts; a part's own buttons go in its PageHeader. A new part: a
 * route with `meta: { tabs: true }`, and a tab here. There's room for five on a phone; for
 * more, make the fifth one "Meer", a page with the rest.
 */
const tabs = [
  { name: 'calendar', icon: 'calendar', activeIcon: 'calendar-fill', label: 'Kalender' },
  { name: 'tasks', icon: 'checklist', activeIcon: 'checklist-fill', label: 'Taken' },
] as const

const route = useRoute()
const current = computed(() => tabs.findIndex((tab) => tab.name === route.name))

/** Tapping the tab you're on scrolls its page back to the top */
function onTap(index: number) {
  if (index !== current.value) return
  document.querySelector('main')?.scrollTo({
    top: 0,
    behavior: prefersReducedMotion() ? 'instant' : 'smooth',
  })
}
</script>

<template>
  <nav aria-label="Onderdelen" class="tab-bar glass" :style="{ '--tabs': tabs.length }">
    <ul class="relative grid auto-cols-fr grid-flow-col" role="list">
      <!-- One highlight for all tabs, so it can slide from one to the next -->
      <li
        v-if="current >= 0"
        class="highlight"
        :style="{ width: `${100 / tabs.length}%`, translate: `${current * 100}% 0` }"
        role="presentation"
      />
      <li v-for="(tab, i) in tabs" :key="tab.name">
        <!-- RouterLink marks the current one with aria-current="page" -->
        <RouterLink :to="{ name: tab.name }" class="tab" @click="onTap(i)">
          <AppIcon :name="i === current ? tab.activeIcon : tab.icon" class="size-6.5" />
          <span class="max-w-full truncate px-0.5">{{ tab.label }}</span>
        </RouterLink>
      </li>
    </ul>
  </nav>
</template>

<style scoped>
.tab-bar {
  position: fixed;
  bottom: var(--tab-bar-bottom);
  /* Centred by its margins: with left: 50% it could only grow to half the screen */
  inset-inline: 0;
  z-index: 20;
  width: fit-content;
  margin-inline: auto;
  height: var(--tab-bar-height);
  border-radius: 999px;
  padding: 0.25rem;
  user-select: none;
  -webkit-user-select: none;
}
.tab {
  position: relative;
  display: flex;
  /* As wide as fits: on phones, more tabs make each one narrower */
  width: min(6.25rem, (100vw - 2rem) / var(--tabs));
  height: calc(var(--tab-bar-height) - 0.5rem);
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 0.0625rem;
  border-radius: 999px;
  font-size: 0.6875rem;
  line-height: 1.2;
  font-weight: 500;
  color: rgb(60 60 67 / 0.85);
  /* No link preview when holding a tab */
  -webkit-touch-callout: none;
}
.tab[aria-current='page'] {
  font-weight: 700;
  color: #000;
}
.tab:focus-visible {
  outline: 2px solid black;
  outline-offset: -2px;
}
.highlight {
  position: absolute;
  inset-block: 0;
  left: 0;
  border-radius: 999px;
  background-color: rgb(0 0 0 / 0.08);
}
@media (prefers-reduced-motion: no-preference) {
  .highlight {
    transition: translate 0.35s cubic-bezier(0.3, 1.2, 0.5, 1);
  }
  .tab > svg {
    transition: scale 0.15s ease-out;
  }
  .tab:active > svg {
    scale: 0.88;
  }
}
@media (forced-colors: active) {
  .highlight {
    border: 2px solid Highlight;
  }
}
</style>
