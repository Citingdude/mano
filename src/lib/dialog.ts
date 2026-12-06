/**
 * Light dismiss for `<dialog closedby="any">` in browsers without `closedby` (Safari).
 * Checks the pointer position rather than event.target, because the dialog itself is the
 * target for clicks on its own padding. Press and release must both be outside.
 * `dismiss` closes the dialog; pass an animated close to keep the exit animation.
 */
export function polyfillClosedBy(
  dialog: HTMLDialogElement,
  dismiss: () => void = () => dialog.close(),
) {
  if ('closedBy' in HTMLDialogElement.prototype) return

  const outside = (e: PointerEvent) => {
    const r = dialog.getBoundingClientRect()
    return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom
  }
  let pressedOutside = false
  dialog.addEventListener('pointerdown', (e) => {
    pressedOutside = outside(e)
  })
  dialog.addEventListener('pointerup', (e) => {
    if (pressedOutside && outside(e)) dismiss()
  })
}
