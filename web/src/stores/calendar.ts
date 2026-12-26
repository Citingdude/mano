import { defineStore } from 'pinia'
import { computed, ref, watch } from 'vue'
import { newId } from '@/lib/date'
import { api } from '@/api/client'
import { read } from '@/lib/storage'
import type { Change, Persisted } from '@/lib/sync'
import { addDays, daysBetween, moveOccurrence, occurrenceOn } from '@/lib/recurrence'
import type { CalendarEvent, EventFields, EventOnDay, ShiftType } from '@/lib/types'
import { useSyncStore } from './sync'

/** This device's data from before the backend; uploaded once, then kept as a backup */
const LEGACY_KEY = 'mano:v1'
const LEGACY_BACKUP_KEY = 'mano:v1:uploaded'
/** The last calendar from the server (plus local changes), so the app opens offline */
const CACHE_KEY = 'mano:calendar'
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

/** Checks that unknown JSON (from storage or an imported file) has the expected shape. */
export function parsePersisted(data: unknown): Persisted | null {
  if (!data || typeof data !== 'object') return null
  const d = data as Partial<Persisted>
  if (d.version !== 1) return null
  if (!Array.isArray(d.shiftTypes) || !Array.isArray(d.events)) return null
  if (!d.shifts || typeof d.shifts !== 'object') return null
  // Exports from before there were tasks don't have them
  if (d.tasks !== undefined && !Array.isArray(d.tasks)) return null
  return d as Persisted
}

/** Shifts and plans; stores/sync.ts keeps them in sync with the server */
export const useCalendarStore = defineStore('calendar', () => {
  const sync = useSyncStore()
  const { commit } = sync
  const cached = read(CACHE_KEY, parsePersisted)
  /** date (YYYY-MM-DD) -> shift type id */
  const shifts = ref<Record<string, string>>(cached?.shifts ?? {})
  const events = ref<CalendarEvent[]>(cached?.events ?? [])
  /** Shift types from imported data that aren't built in (the server keeps none) */
  const extraTypes = ref<ShiftType[]>(cached?.shiftTypes ?? [])
  const shiftTypes = computed(() => withDefaults(extraTypes.value, shifts.value))

  /** What's kept on this device, and the calendar part of an export file */
  function snapshot(): Persisted {
    return {
      version: 1,
      shiftTypes: shiftTypes.value,
      shifts: shifts.value,
      events: events.value,
    }
  }

  watch(
    [shifts, events, extraTypes],
    () => localStorage.setItem(CACHE_KEY, JSON.stringify(snapshot())),
    { deep: true },
  )

  // ---- Applying changes locally ----

  function upsertEvent(e: CalendarEvent) {
    const i = events.value.findIndex((x) => x.id === e.id)
    if (i < 0) events.value.push(e)
    else events.value[i] = e
  }

  function apply(change: Change) {
    switch (change.kind) {
      case 'shift':
        if (change.typeId) shifts.value[change.date] = change.typeId
        else delete shifts.value[change.date]
        break
      case 'event':
        upsertEvent(change.event)
        break
      case 'removeEvent':
        events.value = events.value.filter((e) => e.id !== change.id)
        break
      case 'import': {
        // The file's shift wins on a date, events are combined by id, nothing is deleted
        const { data } = change
        shifts.value = { ...shifts.value, ...data.shifts }
        const known = new Set(extraTypes.value.map((t) => t.id))
        extraTypes.value.push(...data.shiftTypes.filter((t) => !known.has(t.id)))
        for (const e of data.events) upsertEvent(e)
        break
      }
    }
  }

  // ---- Talking to the server ----

  let legacyQueued = false

  /** Queues this device's pre-backend data for upload, once per app start */
  function uploadLegacyData() {
    if (legacyQueued) return
    legacyQueued = true
    const legacy = read(LEGACY_KEY, parsePersisted)
    const alreadyQueued = sync.outbox.some((q) => q.change.kind === 'import' && q.change.legacy)
    if (legacy && !alreadyQueued) commit({ kind: 'import', data: legacy, legacy: true })
  }

  sync.register({
    apply,
    beforeRefresh: uploadLegacyData,
    async load() {
      const { data, response } = await api.GET('/api/calendar')
      if (!data) return { response }
      return {
        response,
        show() {
          shifts.value = data.shifts
          events.value = data.events
        },
      }
    },
    onStored(change) {
      if (change.kind !== 'import' || !change.legacy) return
      const legacy = localStorage.getItem(LEGACY_KEY)
      if (legacy) localStorage.setItem(LEGACY_BACKUP_KEY, legacy)
      localStorage.removeItem(LEGACY_KEY)
    },
    reset() {
      shifts.value = {}
      events.value = []
      extraTypes.value = []
      legacyQueued = false
    },
  })

  // ---- What the app uses ----

  function shiftTypeFor(date: string): ShiftType | undefined {
    const id = shifts.value[date]
    return id ? shiftTypes.value.find((t) => t.id === id) : undefined
  }

  function setShift(date: string, typeId: string | null) {
    commit({ kind: 'shift', date, typeId })
  }

  /**
   * Events on a date. Those lasting several days come first, the earliest on top, so they
   * line up from day to day; then untimed ones, then by time (HH:MM sorts as text).
   */
  function eventsOn(date: string): EventOnDay[] {
    const found: EventOnDay[] = []
    for (const e of events.value) {
      const start = occurrenceOn(e, date)
      if (!start) continue
      const dayCount = daysBetween(e.date, e.endDate ?? e.date) + 1
      found.push({ ...e, start, dayNumber: daysBetween(start, date) + 1, dayCount })
    }
    const order = (e: EventOnDay) => (e.dayCount > 1 ? `0${e.start}${e.id}` : `1${e.time ?? ''}`)
    return found.sort((a, b) => order(a).localeCompare(order(b)))
  }

  /** Trims the title and drops empty optional fields; null when the title is empty. */
  function clean(fields: EventFields): Omit<CalendarEvent, 'id'> | null {
    const { date, endDate, time, personId, repeat, repeatUntil } = fields
    const title = fields.title.trim()
    if (!title) return null
    return {
      date,
      title,
      ...(endDate && endDate > date ? { endDate } : {}),
      ...(time ? { time } : {}),
      ...(personId ? { personId } : {}),
      ...(repeat ? { repeat, ...(repeatUntil ? { repeatUntil } : {}) } : {}),
    }
  }

  const eventById = (id: string) => events.value.find((e) => e.id === id)

  function addEvent(fields: EventFields) {
    const f = clean(fields)
    if (f) commit({ kind: 'event', event: { id: newId(), ...f } })
  }

  /** Replaces what the user fills in; for a repeating event, every time. */
  function updateEvent(id: string, fields: EventFields) {
    const f = clean(fields)
    const existing = eventById(id)
    if (!f || !existing) return
    // Days left out stay left out, also when the event moves to another day of the week
    const skippedDates = existing.skippedDates
      ?.map((d) => moveOccurrence(existing, f, d))
      .filter((d) => d !== null)
    commit({
      kind: 'event',
      event: { id, ...f, ...(skippedDates?.length ? { skippedDates } : {}) },
    })
  }

  /** Changes one time of a repeating event (`start`, its first day): it becomes its own event */
  function updateOccurrence(id: string, start: string, fields: EventFields) {
    const f = clean({ ...fields, repeat: '' })
    const existing = eventById(id)
    if (!f || !existing) return
    const length = daysBetween(existing.date, existing.endDate ?? existing.date)
    const before = clean({ ...existing, date: start, endDate: addDays(start, length), repeat: '' })
    if (JSON.stringify(f) === JSON.stringify(before)) return
    // Add before leaving out: if only the first arrives, it's there twice rather than gone
    addEvent(f)
    skipOccurrence(id, start)
  }

  /** Leaves out one time of a repeating event */
  function skipOccurrence(id: string, start: string) {
    const existing = eventById(id)
    if (!existing) return
    const skippedDates = [...new Set([...(existing.skippedDates ?? []), start])].sort()
    commit({ kind: 'event', event: { ...existing, skippedDates } })
  }

  /** Puts back one time that was left out (undo) */
  function restoreOccurrence(id: string, start: string) {
    const existing = eventById(id)
    if (!existing) return
    const { skippedDates = [], ...event } = existing
    const left = skippedDates.filter((d) => d !== start)
    commit({ kind: 'event', event: { ...event, ...(left.length ? { skippedDates: left } : {}) } })
  }

  function removeEvent(id: string) {
    commit({ kind: 'removeEvent', id })
  }

  /** Puts a removed event back (undo) */
  function restoreEvent(e: CalendarEvent) {
    if (!events.value.some((x) => x.id === e.id)) commit({ kind: 'event', event: e })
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
    updateOccurrence,
    skipOccurrence,
    restoreOccurrence,
    removeEvent,
    restoreEvent,
    snapshot,
  }
})
