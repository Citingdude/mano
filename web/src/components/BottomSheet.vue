<script setup lang="ts">
import { onMounted, ref, useId } from 'vue'
import { polyfillClosedBy } from '@/lib/dialog'
import { closeAnimated } from '@/lib/motion'
import { prefersReducedMotion } from '@/lib/swipe'
import AppIcon from './AppIcon.vue'

/**
 * A native modal shown as a bottom sheet: Esc, back gesture, tap outside
 * (closedby), focus trap and focus return come from <dialog>. Drag the header
 * down to close. The parent mounts it to open it and unmounts it on `close`.
 */
defineProps<{ title: string }>()
const emit = defineEmits<{ close: [] }>()
const dialog = ref<HTMLDialogElement>()
const titleId = useId()

/** Slides the sheet out, then closes it; the parent unmounts it on the `close` event */
function close() {
  if (dialog.value) closeAnimated(dialog.value)
}

/** Esc and native light dismiss: animate out instead of closing at once */
function onCancel(e: Event) {
  e.preventDefault()
  close()
}
defineExpose({ close })

onMounted(() => {
  if (!dialog.value) return
  polyfillClosedBy(dialog.value, close)
  dialog.value.showModal()
  // Open at the top, whatever got initial focus
  dialog.value.scrollTop = 0
})

// Drag the handle or header down to close, like a native sheet
let dragStart: { y: number; t: number; id: number } | null = null
let dragY = 0

function onDragStart(e: PointerEvent) {
  if (e.pointerType === 'mouse' || (e.target as HTMLElement).closest('button')) return
  dragStart = { y: e.clientY, t: e.timeStamp, id: e.pointerId }
  dragY = 0
  ;(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
}

function onDragMove(e: PointerEvent) {
  if (!dragStart || e.pointerId !== dragStart.id || !dialog.value) return
  dragY = Math.max(0, e.clientY - dragStart.y)
  dialog.value.style.transition = 'none'
  dialog.value.style.translate = `0 ${dragY}px`
}

function onDragEnd(e: PointerEvent) {
  const d = dialog.value
  if (!dragStart || e.pointerId !== dragStart.id || !d) return
  const speed = dragY / Math.max(1, e.timeStamp - dragStart.t)
  dragStart = null
  d.style.transition = ''
  d.style.translate = ''
  if (dragY > d.offsetHeight / 3 || (dragY > 40 && speed > 0.5)) {
    if (prefersReducedMotion()) return d.close()
    d.animate([{ translate: `0 ${dragY}px` }, { translate: '0 100%' }], {
      duration: 180,
      easing: 'ease-in',
      fill: 'forwards',
    }).onfinish = () => d.close()
  } else if (dragY > 0) {
    d.animate([{ translate: `0 ${dragY}px` }, { translate: '0 0' }], {
      duration: 180,
      easing: 'ease-out',
    })
  }
}
</script>

<template>
  <!-- autofocus on the dialog itself: no field gets focus, so no keyboard pops up -->
  <dialog
    ref="dialog"
    closedby="any"
    autofocus
    :aria-labelledby="titleId"
    class="sheet mx-auto mt-auto w-full max-w-lg overflow-y-auto rounded-t-[1.75rem] bg-canvas px-4 pb-[max(1rem,env(safe-area-inset-bottom))] shadow-2xl"
    @cancel="onCancel"
    @close="emit('close')"
  >
    <div
      class="drag sticky top-0 z-10 -mx-4 bg-canvas px-4 pt-1.5 pb-3"
      @pointerdown="onDragStart"
      @pointermove="onDragMove"
      @pointerup="onDragEnd"
      @pointercancel="onDragEnd"
    >
      <div class="mx-auto mb-2 h-[5px] w-9 rounded-full bg-black/15" aria-hidden="true" />
      <div class="flex items-center justify-between gap-2">
        <div class="min-w-0">
          <h1 :id="titleId" class="truncate text-xl font-bold tracking-tight">{{ title }}</h1>
          <slot name="subtitle" />
        </div>
        <button
          type="button"
          class="-mr-1.5 grid size-11 shrink-0 place-items-center rounded-full"
          aria-label="Sluiten"
          @click="close"
        >
          <span class="grid size-8 place-items-center rounded-full bg-black/5 text-secondary">
            <AppIcon name="xmark" class="size-4" />
          </span>
        </button>
      </div>
    </div>

    <slot :close="close" />
  </dialog>
</template>

<style scoped>
.sheet {
  /* Sit above the on-screen keyboard (see lib/keyboard.ts) */
  margin-bottom: var(--keyboard-inset, 0px);
  max-height: calc(90dvh - var(--keyboard-inset, 0px));
}
.sheet::backdrop {
  background-color: rgb(0 0 0 / 0.25);
}
.drag {
  touch-action: none;
}

/*
 * Enter with @starting-style; exit through [data-closing] (see lib/motion.ts), which
 * keeps the sheet open in the top layer until these transitions end.
 * Closed/closing state: */
.sheet {
  opacity: 0;
  transition-property: opacity, translate;
  transition-duration: 0.2s;
  transition-timing-function: ease-in;
  @media (prefers-reduced-motion: no-preference) {
    translate: 0 100%;
  }
  @media (prefers-reduced-motion: reduce) {
    transition-duration: 0.1s;
  }
}
/* The dimming fades through opacity, not background-color: a full-screen colour change
   repaints every frame, opacity stays on the compositor */
.sheet::backdrop {
  transition: opacity 0.2s ease-in;
}
.sheet[data-closing]::backdrop {
  opacity: 0;
}

/* Open state */
.sheet[open]:where(:not([data-closing])) {
  opacity: 1;
  transition-duration: 0.28s;
  transition-timing-function: cubic-bezier(0.2, 0.8, 0.2, 1);
  @starting-style {
    opacity: 0;
  }
  @media (prefers-reduced-motion: no-preference) {
    translate: 0 0;
    @starting-style {
      translate: 0 100%;
    }
  }
  @media (prefers-reduced-motion: reduce) {
    transition-duration: 0.1s;
  }

  &::backdrop {
    transition-timing-function: ease-out;
    @starting-style {
      opacity: 0;
    }
  }
}
</style>
