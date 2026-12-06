import { defineStore } from 'pinia'
import { ref, watch } from 'vue'
import { newId } from '@/lib/date'
import type { CalendarEvent, EventFields, ShiftType } from '@/lib/types'

const STORAGE_KEY = 'mano:v1'

/** The shift types, in the order they're offered. Ids are stored per day: never change one. */
const DEFAULT_SHIFT_TYPES: ShiftType[] = [
  {
    id: 'pca',
    code: 'PCA',
    label: 'Profycapacitatie',
    hours: '9u – 17u06',
    bg: '#ddd6fe',
    fg: '#5b21b6',
  },
  { id: 'p9', code: 'P9', label: 'Papierwerk', hours: '9u – 17u06', bg: '#e2e8f0', fg: '#334155' },
  { id: 'p8', code: 'P8', label: 'Papierwerk', hours: '8u – 16u06', bg: '#d6d3d1', fg: '#44403c' },
  { id: 'nacht', code: 'N', label: 'Nacht', hours: '21u – 7u', bg: '#a5b4fc', fg: '#312e81' },
  { id: 'd8', code: 'D8', label: 'Dag', hours: 'om 8u', bg: '#bae6fd', fg: '#075985' },
  { id: 'd9', code: 'D9', label: 'Dag', hours: 'om 9u', bg: '#bfdbfe', fg: '#1e40af' },
  { id: 'vroege', code: 'VR', label: 'Vroege', bg: '#fde68a', fg: '#92400e' },
  { id: 'late', code: 'L', label: 'Late', bg: '#99f6e4', fg: '#115e59' },
  { id: 'verlof', code: 'V', label: 'Verlof', bg: '#fecaca', fg: '#991b1b' },
  { id: 'compensatie', code: 'C', label: 'Compensatie', bg: '#d9f99d', fg: '#3f6212' },
  { id: 'ziek', code: 'Z', label: 'Ziek', bg: '#fed7aa', fg: '#9a3412' },
  { id: 'feestdag', code: 'F', label: 'Feestdag', bg: '#f5d0fe', fg: '#86198f' },
]

/**
 * The built-in types always win (so a new list reaches existing data and imports). A saved
 * type that isn't built in any more is kept only while a day still uses it, e.g. the old
 * plain 'dag'.
 */
function withDefaults(saved: ShiftType[], shifts: Record<string, string>): ShiftType[] {
  const used = new Set(Object.values(shifts))
  const builtIn = new Set(DEFAULT_SHIFT_TYPES.map((t) => t.id))
  return [...DEFAULT_SHIFT_TYPES, ...saved.filter((t) => !builtIn.has(t.id) && used.has(t.id))]
}

export interface Persisted {
  version: 1
  shiftTypes: ShiftType[]
  shifts: Record<string, string>
  events: CalendarEvent[]
}

/** Checks that unknown JSON (from storage or an imported file) has the expected shape. */
export function parsePersisted(data: unknown): Persisted | null {
  if (!data || typeof data !== 'object') return null
  const d = data as Partial<Persisted>
  if (d.version !== 1) return null
  if (!Array.isArray(d.shiftTypes) || !Array.isArray(d.events)) return null
  if (!d.shifts || typeof d.shifts !== 'object') return null
  return d as Persisted
}

function load(): Persisted | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    return raw ? parsePersisted(JSON.parse(raw)) : null
  } catch {
    return null
  }
}

export const useCalendarStore = defineStore('calendar', () => {
  const saved = load()
  /** date (YYYY-MM-DD) -> shift type id */
  const shifts = ref<Record<string, string>>(saved?.shifts ?? {})
  const shiftTypes = ref<ShiftType[]>(withDefaults(saved?.shiftTypes ?? [], shifts.value))
  const events = ref<CalendarEvent[]>(saved?.events ?? [])

  function snapshot(): Persisted {
    return {
      version: 1,
      shiftTypes: shiftTypes.value,
      shifts: shifts.value,
      events: events.value,
    }
  }

  watch(
    [shiftTypes, shifts, events],
    () => localStorage.setItem(STORAGE_KEY, JSON.stringify(snapshot())),
    { deep: true },
  )

  /**
   * Merges imported data into the current data: the file's shift wins on a
   * date, events are combined by id. Nothing is deleted.
   */
  function mergeData(data: Persisted) {
    shifts.value = { ...shifts.value, ...data.shifts }
    shiftTypes.value = withDefaults([...shiftTypes.value, ...data.shiftTypes], shifts.value)

    const byId = new Map(events.value.map((e) => [e.id, e]))
    for (const e of data.events) byId.set(e.id, e)
    events.value = [...byId.values()]
  }

  function shiftTypeFor(date: string): ShiftType | undefined {
    const id = shifts.value[date]
    return id ? shiftTypes.value.find((t) => t.id === id) : undefined
  }

  function setShift(date: string, typeId: string | null) {
    if (typeId) shifts.value[date] = typeId
    else delete shifts.value[date]
  }

  /** Events on a date, chronologically: untimed first, then by time (HH:MM sorts as text). */
  function eventsOn(date: string): CalendarEvent[] {
    return events.value
      .filter((e) => e.date === date)
      .sort((a, b) => (a.time ?? '').localeCompare(b.time ?? ''))
  }

  /** Trims the title and drops empty optional fields; null when the title is empty. */
  function clean({ title, time, personId }: EventFields): EventFields | null {
    const t = title.trim()
    if (!t) return null
    return { title: t, ...(time ? { time } : {}), ...(personId ? { personId } : {}) }
  }

  function addEvent(date: string, fields: EventFields) {
    const f = clean(fields)
    if (f) events.value.push({ id: newId(), date, ...f })
  }

  /** Replaces an event's title, time and person; an empty title is ignored. */
  function updateEvent(id: string, fields: EventFields) {
    const f = clean(fields)
    const i = events.value.findIndex((e) => e.id === id)
    if (!f || i < 0) return
    events.value[i] = { id, date: events.value[i]!.date, ...f }
  }

  function removeEvent(id: string) {
    events.value = events.value.filter((e) => e.id !== id)
  }

  /** Puts a removed event back (undo) */
  function restoreEvent(e: CalendarEvent) {
    if (!events.value.some((x) => x.id === e.id)) events.value.push(e)
  }

  return {
    shiftTypes,
    shifts,
    events,
    shiftTypeFor,
    setShift,
    eventsOn,
    addEvent,
    updateEvent,
    removeEvent,
    restoreEvent,
    snapshot,
    mergeData,
  }
})
