import { defineStore } from 'pinia'
import { ref, watch } from 'vue'
import { newId } from '@/lib/date'
import type { CalendarEvent, ShiftType } from '@/lib/types'

const STORAGE_KEY = 'mano:v1'

const DEFAULT_SHIFT_TYPES: ShiftType[] = [
  { id: 'vroege', code: 'VR', label: 'Vroege', bg: '#fde68a', fg: '#92400e' },
  { id: 'dag', code: 'D', label: 'Dag', bg: '#bae6fd', fg: '#075985' },
  { id: 'late', code: 'L', label: 'Late', bg: '#99f6e4', fg: '#115e59' },
  { id: 'nacht', code: 'N', label: 'Nacht', bg: '#a5b4fc', fg: '#312e81' },
  { id: 'verlof', code: 'V', label: 'Verlof', bg: '#fecaca', fg: '#991b1b' },
]

interface Persisted {
  version: 1
  shiftTypes: ShiftType[]
  shifts: Record<string, string>
  events: CalendarEvent[]
}

function load(): Persisted | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    const data = raw ? (JSON.parse(raw) as Persisted) : null
    return data?.version === 1 ? data : null
  } catch {
    return null
  }
}

export const useCalendarStore = defineStore('calendar', () => {
  const saved = load()
  const shiftTypes = ref<ShiftType[]>(saved?.shiftTypes ?? DEFAULT_SHIFT_TYPES)
  /** date (YYYY-MM-DD) -> shift type id */
  const shifts = ref<Record<string, string>>(saved?.shifts ?? {})
  const events = ref<CalendarEvent[]>(saved?.events ?? [])

  watch(
    [shiftTypes, shifts, events],
    () => {
      const data: Persisted = {
        version: 1,
        shiftTypes: shiftTypes.value,
        shifts: shifts.value,
        events: events.value,
      }
      localStorage.setItem(STORAGE_KEY, JSON.stringify(data))
    },
    { deep: true },
  )

  function shiftTypeFor(date: string): ShiftType | undefined {
    const id = shifts.value[date]
    return id ? shiftTypes.value.find((t) => t.id === id) : undefined
  }

  function setShift(date: string, typeId: string | null) {
    if (typeId) shifts.value[date] = typeId
    else delete shifts.value[date]
  }

  function eventsOn(date: string): CalendarEvent[] {
    return events.value.filter((e) => e.date === date)
  }

  function addEvent(date: string, title: string) {
    const t = title.trim()
    if (t) events.value.push({ id: newId(), date, title: t })
  }

  function removeEvent(id: string) {
    events.value = events.value.filter((e) => e.id !== id)
  }

  return { shiftTypes, shifts, events, shiftTypeFor, setShift, eventsOn, addEvent, removeEvent }
})
