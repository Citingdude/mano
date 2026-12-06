import { nextTick } from 'vue'

/** Waits until an element's running transitions/animations end (2s failsafe). */
export async function animationsSettled(el: Element) {
  const animations = el.getAnimations({ subtree: true })
  if (!animations.length) return
  await Promise.race([
    Promise.allSettled(animations.map((a) => a.finished)),
    new Promise((r) => setTimeout(r, 2000)),
  ])
}

/**
 * Closes a dialog with an exit animation: `data-closing` moves it to its closed
 * styles while it stays in the top layer, and it closes once those transitions end.
 * Used everywhere rather than transitioning `display`/`overlay` natively: the parent
 * unmounts the dialog on `close`, which would cut a native exit short (and Safari and
 * Firefox can't transition `overlay` anyway).
 */
export async function closeAnimated(dialog: HTMLDialogElement) {
  if (!dialog.open || dialog.hasAttribute('data-closing')) return
  dialog.setAttribute('data-closing', '')
  await animationsSettled(dialog)
  dialog.close()
}

/**
 * Runs a DOM-changing update as a same-document view transition, when supported.
 * `update` changes reactive state; the new state is captured after Vue has rendered.
 * Reduced motion is handled in CSS (the transition then completes instantly).
 */
export function viewTransition(update: () => void) {
  if (!document.startViewTransition) {
    update()
    return null
  }
  return document.startViewTransition(async () => {
    update()
    await nextTick()
  })
}
