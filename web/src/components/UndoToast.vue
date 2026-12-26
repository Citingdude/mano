<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { prefersReducedMotion } from '@/lib/swipe'
import AppIcon from './AppIcon.vue'

/**
 * A banner at the top of the screen, like an iOS notification: offering to undo
 * something, or (without `undo`) just telling something. It leaves by itself after a while;
 * holding, hovering or focusing it pauses that, and swiping it up dismisses it. The parent
 * mounts it to show it and unmounts it on `dismiss` or `undo`. New text (more of the same
 * kind of change) gives it the full time again.
 */
const props = withDefaults(
  defineProps<{
    title: string
    detail: string
    duration?: number
    /** What it's about: something deleted, finished, or gone wrong */
    tone?: 'delete' | 'done' | 'warning'
    /** Whether to offer the "Ongedaan maken" button */
    undo?: boolean
  }>(),
  { duration: 6000, tone: 'delete', undo: true },
)
const emit = defineEmits<{ undo: []; dismiss: [] }>()
const el = ref<HTMLElement>()

const TONES = {
  delete: { icon: 'trash', style: 'bg-danger/10 text-danger' },
  done: { icon: 'check', style: 'bg-green-600/12 text-green-700' },
  warning: { icon: 'exclamation', style: 'bg-amber-500/15 text-amber-700' },
} as const

let timer: ReturnType<typeof setTimeout> | undefined
let left = props.duration
let startedAt = 0
/** Reasons the timer is paused: pointer down, hover, keyboard focus */
const holds = new Set<string>()

function run() {
  clearTimeout(timer)
  startedAt = Date.now()
  timer = setTimeout(() => emit('dismiss'), left)
}
function hold(reason: string) {
  if (!holds.size) {
    clearTimeout(timer)
    left = Math.max(1500, left - (Date.now() - startedAt))
  }
  holds.add(reason)
}
function release(reason: string) {
  holds.delete(reason)
  if (!holds.size) run()
}
onMounted(run)
watch(
  () => [props.title, props.detail],
  () => {
    left = props.duration
    if (!holds.size) run()
  },
)
onBeforeUnmount(() => clearTimeout(timer))

// Swipe up to dismiss; downwards it resists, like a notification
let drag: { y: number; t: number; id: number } | null = null
let dy = 0

function onDown(e: PointerEvent) {
  hold('pointer')
  if ((e.target as HTMLElement).closest('button')) return
  drag = { y: e.clientY, t: e.timeStamp, id: e.pointerId }
  dy = 0
  el.value?.setPointerCapture(e.pointerId)
}
function onMove(e: PointerEvent) {
  if (!drag || e.pointerId !== drag.id || !el.value) return
  const raw = e.clientY - drag.y
  dy = raw < 0 ? raw : Math.sqrt(raw) * 2
  el.value.style.transition = 'none'
  el.value.style.translate = `0 ${dy}px`
}
function onUp(e: PointerEvent) {
  release('pointer')
  const t = el.value
  if (!drag || e.pointerId !== drag.id || !t) return
  const speed = -dy / Math.max(1, e.timeStamp - drag.t)
  drag = null
  t.style.transition = ''
  t.style.translate = ''
  if (dy < -40 || (dy < -10 && speed > 0.4)) {
    // Carry on upwards from where the finger let go, then leave without a second animation
    if (!prefersReducedMotion()) {
      t.animate([{ translate: `0 ${dy}px` }, { translate: '0 -150%' }], {
        duration: 160,
        easing: 'ease-in',
        fill: 'forwards',
      })
      t.dataset.swiped = ''
    }
    emit('dismiss')
  } else if (dy !== 0 && !prefersReducedMotion()) {
    t.animate([{ translate: `0 ${dy}px` }, { translate: '0 0' }], {
      duration: 220,
      easing: 'cubic-bezier(0.2, 0.8, 0.2, 1)',
    })
  }
}
</script>

<template>
  <div
    ref="el"
    class="toast glass pointer-events-auto flex w-full max-w-md min-w-0 items-center gap-3 rounded-[1.375rem] py-2 pr-2 pl-2.5"
    @pointerdown="onDown"
    @pointermove="onMove"
    @pointerup="onUp"
    @pointercancel="onUp"
    @mouseenter="hold('hover')"
    @mouseleave="release('hover')"
    @focusin="hold('focus')"
    @focusout="release('focus')"
  >
    <span
      class="grid size-9 shrink-0 place-items-center rounded-full"
      :class="TONES[tone].style"
      aria-hidden="true"
    >
      <AppIcon :name="TONES[tone].icon" class="size-[1.125rem]" />
    </span>
    <span class="min-w-0 flex-1 leading-tight" :class="!undo && 'py-1 pr-2'">
      <span class="block text-[15px] font-semibold">{{ title }}</span>
      <span class="block text-sm text-secondary" :class="undo && 'truncate'">{{ detail }}</span>
    </span>
    <button
      v-if="undo"
      type="button"
      class="min-h-10 shrink-0 rounded-full bg-black px-4 text-sm font-semibold text-white active:bg-gray-800"
      @click="emit('undo')"
    >
      Ongedaan maken
    </button>
  </div>
</template>

<style scoped>
.toast {
  /* A little more solid than the toolbar pills: it sits on top of busy content */
  background-color: rgb(255 255 255 / 0.92);
  touch-action: none;
  user-select: none;
  -webkit-user-select: none;
}
</style>
