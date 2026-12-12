import type { Schema } from '@/api/client'

export interface ShiftType {
  id: string
  code: string
  label: string
  /** Working hours, e.g. '9u – 17u06'; absent when they vary */
  hours?: string
  bg: string
  fg: string
}

/**
 * A plan on a day: `date` is YYYY-MM-DD, `time` HH:MM (absent: no set time), `personId` a
 * user id (absent: a shared plan). Generated from the API: see `pnpm generate:types`.
 */
export type CalendarEvent = Schema<'CalendarEvent'>

/** The parts of an event the user fills in */
export type EventFields = Pick<CalendarEvent, 'title' | 'time' | 'personId'>
