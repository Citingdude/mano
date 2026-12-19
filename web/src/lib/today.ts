import { readonly, ref } from 'vue'
import { dateKey } from './date'

const current = ref(dateKey(new Date()))

function update() {
  current.value = dateKey(new Date())
}

let timer: ReturnType<typeof setTimeout> | undefined

/** Updates just after the next midnight, then keeps doing so every night */
function scheduleMidnight() {
  clearTimeout(timer)
  const now = new Date()
  const next = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 0, 0, 1)
  timer = setTimeout(() => {
    update()
    scheduleMidnight()
  }, next.getTime() - now.getTime())
}

// Phones freeze timers while the app is in the background, so a midnight timer can fire
// late or not at all: also look again whenever the app comes back
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState !== 'visible') return
  update()
  scheduleMidnight()
})
scheduleMidnight()

/**
 * Today's date as YYYY-MM-DD, kept current: it changes at midnight, so an installed app
 * left open overnight doesn't keep showing yesterday as today.
 */
export const today = readonly(current)
