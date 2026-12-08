import { onBeforeUnmount, ref } from 'vue'

/** Whether a media query matches, kept up to date */
export function useMediaQuery(query: string) {
  const mql = matchMedia(query)
  const matches = ref(mql.matches)
  const onChange = (e: MediaQueryListEvent) => (matches.value = e.matches)
  mql.addEventListener('change', onChange)
  onBeforeUnmount(() => mql.removeEventListener('change', onChange))
  return matches
}

/** Wide screens (Tailwind's lg): the day's details sit beside the month, not below it */
export const WIDE = '(width >= 64rem)'
