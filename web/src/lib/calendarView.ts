import { ref } from 'vue'
import { today } from './today'

/**
 * What the calendar is showing. Kept outside the view, so switching to another tab and
 * back returns to the same month and day, as tabs do on iOS.
 */
const now = new Date(`${today.value}T00:00:00`)
export const month = ref(new Date(now.getFullYear(), now.getMonth(), 1))
/** The day whose agenda shows below the grid; none by default, so the month fills the screen */
export const selected = ref<string | null>(null)
