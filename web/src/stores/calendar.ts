import { defineStore } from 'pinia'
import { computed, ref, watch } from 'vue'
import { newId } from '@/lib/date'
import { api, type Schema } from '@/api/client'
import { toPerson, type Person } from '@/lib/people'
import { keyFor, send, type Change, type Persisted, type Queued } from '@/lib/sync'
import type { CalendarEvent, EventFields, ShiftType } from '@/lib/types'
import { useAuthStore } from './auth'

export type { Persisted }

/** This device's data from before the backend; uploaded once, then kept as a backup */
const LEGACY_KEY = 'mano:v1'
const LEGACY_BACKUP_KEY = 'mano:v1:uploaded'
/** The last calendar from the server (plus local changes), so the app opens offline */
const CACHE_KEY = 'mano:calendar'
/** Changes not yet stored on the server */
const OUTBOX_KEY = 'mano:outbox'
/** The people plans can be for, as last loaded, so the app opens offline */
const PEOPLE_KEY = 'mano:people'

/**
 * The shift types, in the order they're offered. Ids are stored per day: never change one.
 *
 * Colours go by meaning: early to night runs from sunrise yellow via daytime blue and sunset
 * orange to indigo, paperwork is grey, time off is green, a holiday pink and being ill red.
 */
const DEFAULT_SHIFT_TYPES: ShiftType[] = [
  {
    id: 'pca',
    code: 'PCA',
    label: 'Profycapacitatie',
    hours: '9u – 17u06',
    bg: '#e9d5ff',
    fg: '#6b21a8',
  },
  { id: 'p9', code: 'P9', label: 'Papierwerk', hours: '9u – 17u06', bg: '#c3c9d3', fg: '#1f2937' },
  { id: 'p8', code: 'P8', label: 'Papierwerk', hours: '8u – 16u06', bg: '#e5e7eb', fg: '#374151' },
  { id: 'nacht', code: 'N', label: 'Nacht', hours: '21u – 7u', bg: '#a5a3f5', fg: '#1e1b4b' },
  { id: 'd8', code: 'D8', label: 'Dag', hours: 'om 8u', bg: '#bae6fd', fg: '#075985' },
  { id: 'd9', code: 'D9', label: 'Dag', hours: 'om 9u', bg: '#7cc4fa', fg: '#0c4a6e' },
  { id: 'vroege', code: 'VR', label: 'Vroege', bg: '#fde047', fg: '#713f12' },
  { id: 'late', code: 'L', label: 'Late', bg: '#fdba74', fg: '#7c2d12' },
  { id: 'verlof', code: 'V', label: 'Verlof', bg: '#86efac', fg: '#14532d' },
  { id: 'compensatie', code: 'C', label: 'Compensatie', bg: '#d9f99d', fg: '#3f6212' },
  { id: 'ziek', code: 'Z', label: 'Ziek', bg: '#fca5a5', fg: '#7f1d1d' },
  { id: 'feestdag', code: 'F', label: 'Feestdag', bg: '#f9a8d4', fg: '#831843' },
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
  return d as Persisted
}

function read<T>(key: string, parse: (data: unknown) => T | null): T | null {
  try {
    const raw = localStorage.getItem(key)
    return raw ? parse(JSON.parse(raw)) : null
  } catch {
    return null
  }
}

/**
 * The calendar, kept in sync with the server.
 *
 * Changes show at once: they're applied here and queued in an outbox (kept in
 * localStorage), which is sent to the server in order. Offline, the outbox waits for the
 * next sync. A refresh loads the server's calendar and applies the unsent changes on top.
 */
export const useCalendarStore = defineStore('calendar', () => {
  const cached = read(CACHE_KEY, parsePersisted)
  /** date (YYYY-MM-DD) -> shift type id */
  const shifts = ref<Record<string, string>>(cached?.shifts ?? {})
  const events = ref<CalendarEvent[]>(cached?.events ?? [])
  /** Shift types from imported data that aren't built in (the server keeps none) */
  const extraTypes = ref<ShiftType[]>(cached?.shiftTypes ?? [])
  const shiftTypes = computed(() => withDefaults(extraTypes.value, shifts.value))
  /** Who plans can be for, from the server */
  const loadedPeople = ref<Schema<'Person'>[]>(
    read(PEOPLE_KEY, (d) => (Array.isArray(d) ? (d as Schema<'Person'>[]) : null)) ?? [],
  )
  const people = computed<Person[]>(() => loadedPeople.value.map(toPerson))

  const outbox = ref<Queued[]>(read(OUTBOX_KEY, (d) => (Array.isArray(d) ? d : null)) ?? [])
  /** False after a request couldn't reach the server */
  const online = ref(true)
  const pendingCount = computed(() => outbox.value.length)
  /**
   * How many changes the server refused since the app last said so. The app shows a notice
   * and sets this back to 0; the screen then shows what the server has instead.
   */
  const refusedCount = ref(0)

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
  watch(outbox, () => localStorage.setItem(OUTBOX_KEY, JSON.stringify(outbox.value)), {
    deep: true,
  })
  watch(loadedPeople, () => localStorage.setItem(PEOPLE_KEY, JSON.stringify(loadedPeople.value)))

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

  /** Applies a change here and queues it for the server */
  function commit(change: Change) {
    const key = keyFor(change)
    // A newer change to the same item replaces the queued one, at the end of the queue
    outbox.value = [...outbox.value.filter((q) => q.key !== key), { key, change }]
    apply(change)
    void flush()
  }

  // ---- Talking to the server ----

  /**
   * Makes `work` run once at a time: a call while it runs gets that same run. The slot is
   * cleared in `.finally`, which always runs later. (Clearing it inside an async body is not
   * safe: a body that ends without awaiting, like a flush of an empty outbox, clears it
   * before `??=` stores the finished promise, and every later call then does nothing.)
   */
  function single(work: () => Promise<void>): () => Promise<void> {
    let running: Promise<void> | null = null
    return () => (running ??= work().finally(() => (running = null)))
  }

  /** Sends the outbox in order; stops at the first change that can't be sent now. */
  const flush = single(async () => {
    let refused = false
    while (outbox.value.length) {
      const queued = outbox.value[0]!
      const result = await send(queued.change)

      if (result === 'retry') {
        online.value = false
        return
      }
      if (result === 'unauthorized') {
        // Let the auth store find out; App.vue then shows the login page
        void useAuthStore().check()
        return
      }
      online.value = true
      if (result === 'rejected') {
        // Invalid: sending it again won't help, so drop it and say so
        console.warn('The server refused a change', queued.change)
        refused = true
        refusedCount.value++
      } else if (queued.change.kind === 'import' && queued.change.legacy) {
        const legacy = localStorage.getItem(LEGACY_KEY)
        if (legacy) localStorage.setItem(LEGACY_BACKUP_KEY, legacy)
        localStorage.removeItem(LEGACY_KEY)
      }
      // Only this one: a newer change to the same item may have been queued meanwhile
      outbox.value = outbox.value.filter((q) => q !== queued)
    }
    // The refused change is still on screen: load what the server has now, rather than at
    // the next refresh. (A refresh waits for this flush to end before it loads.)
    if (refused) void refresh()
  })

  let legacyQueued = false

  /** Queues this device's pre-backend data for upload, once per app start */
  function uploadLegacyData() {
    if (legacyQueued) return
    legacyQueued = true
    const legacy = read(LEGACY_KEY, parsePersisted)
    const alreadyQueued = outbox.value.some((q) => q.change.kind === 'import' && q.change.legacy)
    if (legacy && !alreadyQueued) commit({ kind: 'import', data: legacy, legacy: true })
  }

  /** Sends what's waiting, then loads the calendar from the server. */
  const refresh = single(async () => {
    try {
      uploadLegacyData()
      await flush()
      // Still changes waiting: offline (or logged out); the server can't be reached now
      if (outbox.value.length) return

      const [calendar, loaded] = await Promise.all([
        api.GET('/api/calendar'),
        api.GET('/api/people'),
      ])
      if (loaded.data) loadedPeople.value = loaded.data
      const { data, response } = calendar
      if (data) {
        shifts.value = data.shifts
        events.value = data.events
        // Changes made while loading are newer than what the server sent
        for (const q of outbox.value) apply(q.change)
        online.value = true
      } else if (response.status === 401) {
        void useAuthStore().check()
      }
    } catch {
      online.value = false
    }
  })

  /** Forgets the calendar and unsent changes on this device (logging out via the menu) */
  function reset() {
    shifts.value = {}
    events.value = []
    extraTypes.value = []
    loadedPeople.value = []
    outbox.value = []
    legacyQueued = false
  }

  // ---- What the app uses ----

  /** The person a plan is for; undefined for a shared plan (or someone not loaded yet) */
  function personById(id: string | undefined): Person | undefined {
    return id ? people.value.find((p) => p.id === id) : undefined
  }

  function shiftTypeFor(date: string): ShiftType | undefined {
    const id = shifts.value[date]
    return id ? shiftTypes.value.find((t) => t.id === id) : undefined
  }

  function setShift(date: string, typeId: string | null) {
    commit({ kind: 'shift', date, typeId })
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
    if (f) commit({ kind: 'event', event: { id: newId(), date, ...f } })
  }

  /** Replaces an event's title, time and person; an empty title is ignored. */
  function updateEvent(id: string, fields: EventFields) {
    const f = clean(fields)
    const existing = events.value.find((e) => e.id === id)
    if (!f || !existing) return
    commit({ kind: 'event', event: { id, date: existing.date, ...f } })
  }

  function removeEvent(id: string) {
    commit({ kind: 'removeEvent', id })
  }

  /** Puts a removed event back (undo) */
  function restoreEvent(e: CalendarEvent) {
    if (!events.value.some((x) => x.id === e.id)) commit({ kind: 'event', event: e })
  }

  /** Merges an export file into the calendar (see `apply` for how) */
  function mergeData(data: Persisted) {
    commit({ kind: 'import', data })
  }

  return {
    shiftTypes,
    people,
    personById,
    shifts,
    events,
    online,
    pendingCount,
    refusedCount,
    shiftTypeFor,
    setShift,
    eventsOn,
    addEvent,
    updateEvent,
    removeEvent,
    restoreEvent,
    snapshot,
    mergeData,
    refresh,
    reset,
  }
})
