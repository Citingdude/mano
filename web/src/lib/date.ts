/** Local date as YYYY-MM-DD (no timezone shift, unlike toISOString). */
export function dateKey(d: Date): string {
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${d.getFullYear()}-${m}-${day}`
}

export function newId(): string {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 8)
}

const longDay = new Intl.DateTimeFormat('nl-BE', { weekday: 'long', day: 'numeric', month: 'long' })
const shortDay = new Intl.DateTimeFormat('nl-BE', {
  weekday: 'short',
  day: 'numeric',
  month: 'short',
})

/** "dinsdag 22 december", or for several days "di 22 dec – za 26 dec" */
export function formatDays(from: string, to: string): string {
  const [a, b] = [new Date(`${from}T00:00:00`), new Date(`${to}T00:00:00`)]
  return from === to ? longDay.format(a) : `${shortDay.format(a)} – ${shortDay.format(b)}`
}
