import { onBeforeUnmount, onMounted, type Ref } from 'vue'

/**
 * Horizontal swipe on touch screens: the element follows the finger, and a long or fast
 * enough swipe calls onSwipe (1 = swiped left, towards "next"). Vertical drags are left to
 * the browser, so pair this with `touch-action: pan-y` on the element.
 */
export function useHorizontalSwipe(
  target: Ref<HTMLElement | undefined>,
  onSwipe: (dir: 1 | -1) => void,
) {
  let pointerId: number | null = null
  let startX = 0
  let startY = 0
  let startT = 0
  let dragging = false
  /** A drag ends with a click on some cell; swallow it */
  let suppressClickUntil = 0

  function reset(el: HTMLElement) {
    pointerId = null
    dragging = false
    el.style.translate = ''
  }

  function down(e: PointerEvent) {
    if (e.pointerType === 'mouse' || !e.isPrimary) return
    pointerId = e.pointerId
    startX = e.clientX
    startY = e.clientY
    startT = e.timeStamp
    dragging = false
  }

  function move(e: PointerEvent) {
    const el = target.value
    if (!el || e.pointerId !== pointerId) return
    const dx = e.clientX - startX
    const dy = e.clientY - startY
    if (!dragging) {
      if (Math.abs(dx) < 10) return
      // Mostly vertical: not ours
      if (Math.abs(dy) > Math.abs(dx)) {
        pointerId = null
        return
      }
      dragging = true
      el.setPointerCapture(e.pointerId)
    }
    el.style.translate = `${dx}px 0`
  }

  function up(e: PointerEvent) {
    const el = target.value
    if (!el || e.pointerId !== pointerId) return
    const wasDragging = dragging
    reset(el)
    if (!wasDragging) return
    suppressClickUntil = performance.now() + 400
    const dx = e.clientX - startX
    const speed = Math.abs(dx) / Math.max(1, e.timeStamp - startT)
    if (Math.abs(dx) > el.offsetWidth / 4 || (Math.abs(dx) > 30 && speed > 0.4)) {
      onSwipe(dx < 0 ? 1 : -1)
    } else {
      el.animate([{ translate: `${dx}px 0` }, { translate: '0 0' }], {
        duration: 150,
        easing: 'ease-out',
      })
    }
  }

  function cancel(e: PointerEvent) {
    if (target.value && e.pointerId === pointerId) reset(target.value)
  }

  function click(e: MouseEvent) {
    if (performance.now() < suppressClickUntil) {
      e.stopPropagation()
      e.preventDefault()
    }
  }

  const listeners = [
    ['pointerdown', down],
    ['pointermove', move],
    ['pointerup', up],
    ['pointercancel', cancel],
  ] as const

  onMounted(() => {
    const el = target.value
    if (!el) return
    for (const [type, fn] of listeners) el.addEventListener(type, fn)
    el.addEventListener('click', click, { capture: true })
  })
  onBeforeUnmount(() => {
    const el = target.value
    if (!el) return
    for (const [type, fn] of listeners) el.removeEventListener(type, fn)
    el.removeEventListener('click', click, { capture: true })
  })
}

export const prefersReducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches
