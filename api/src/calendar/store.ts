/** The `shifts` and `events` tables. The only place that writes SQL for them. */
import { now } from '../shared/clock.ts'
import { db } from '../shared/db.ts'
import type { CalendarEvent } from './model.ts'

// ---- Reading ----
//
// `?1`/`?2` name the bound values, so each can appear twice. A NULL (missing) end of the
// range makes its condition true.

/** The shifts from `from` to `to` (both included; undefined means no limit), by date */
export function shiftsBetween(from?: string, to?: string): Record<string, string> {
  const rows = db()
    .prepare(
      `SELECT date, shift_type_id FROM shifts
       WHERE (?1 IS NULL OR date >= ?1) AND (?2 IS NULL OR date <= ?2)
       ORDER BY date`,
    )
    .all(from ?? null, to ?? null) as { date: string; shift_type_id: string }[]
  return Object.fromEntries(rows.map((row) => [row.date, row.shift_type_id]))
}

type EventRow = {
  id: string
  date: string
  title: string
  time: string | null
  person_id: string | null
}

/** The events from `from` to `to`, sorted by date, then time (untimed first) */
export function eventsBetween(from?: string, to?: string): CalendarEvent[] {
  const rows = db()
    .prepare(
      `SELECT id, date, title, time, person_id FROM events
       WHERE (?1 IS NULL OR date >= ?1) AND (?2 IS NULL OR date <= ?2)
       ORDER BY date, coalesce(time, ''), created_at`,
    )
    .all(from ?? null, to ?? null) as EventRow[]

  // NULL columns become missing fields, matching the app's optional `time?` and `personId?`
  return rows.map((row) => ({
    id: row.id,
    date: row.date,
    title: row.title,
    ...(row.time !== null && { time: row.time }),
    ...(row.person_id !== null && { personId: row.person_id }),
  }))
}

// ---- Writing ----

/**
 * Creates the event, or replaces it when the id exists (an "upsert").
 *
 * `excluded.x` is the value we tried to insert. created_at/created_by aren't in the UPDATE,
 * so they keep their first value.
 */
export function saveEvent(event: CalendarEvent, userId: string) {
  const time = now()
  db()
    .prepare(
      `INSERT INTO events
           (id, date, title, time, person_id, created_at, created_by, updated_at, updated_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT (id) DO UPDATE SET
           date = excluded.date,
           title = excluded.title,
           time = excluded.time,
           person_id = excluded.person_id,
           updated_at = excluded.updated_at,
           updated_by = excluded.updated_by`,
    )
    .run(
      event.id,
      event.date,
      event.title,
      event.time ?? null,
      event.personId ?? null,
      time,
      userId,
      time,
      userId,
    )
}

/** Sets a day's shift, replacing the one that was there */
export function saveShift(date: string, shiftTypeId: string, userId: string) {
  db()
    .prepare(
      `INSERT INTO shifts (date, shift_type_id, updated_at, updated_by) VALUES (?, ?, ?, ?)
       ON CONFLICT (date) DO UPDATE SET
           shift_type_id = excluded.shift_type_id,
           updated_at = excluded.updated_at,
           updated_by = excluded.updated_by`,
    )
    .run(date, shiftTypeId, now(), userId)
}

/** Clears a day's shift; does nothing when there is none */
export function deleteShift(date: string) {
  db().prepare('DELETE FROM shifts WHERE date = ?').run(date)
}

/** Removes an event; does nothing when it doesn't exist */
export function deleteEvent(id: string) {
  db().prepare('DELETE FROM events WHERE id = ?').run(id)
}
