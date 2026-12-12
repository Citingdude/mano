/**
 * Exposes how much of the layout viewport the on-screen keyboard covers as
 * `--keyboard-inset` on <html>. iOS Safari doesn't resize the page when the keyboard opens,
 * so bottom-anchored UI (the day sheet) would otherwise end up underneath it. On Android the
 * viewport meta's `interactive-widget=resizes-content` resizes the page, and this stays 0.
 */
export function trackKeyboardInset() {
  const vv = window.visualViewport
  if (!vv) return
  const update = () => {
    const inset = Math.max(0, Math.round(window.innerHeight - vv.height - vv.offsetTop))
    document.documentElement.style.setProperty('--keyboard-inset', `${inset}px`)
  }
  vv.addEventListener('resize', update)
  vv.addEventListener('scroll', update)
  update()
}
