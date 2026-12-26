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
 * A plan: `date` is its first day (YYYY-MM-DD), `endDate` its last (absent: one day),
 * `time` HH:MM (absent: no set time), `personId` a person's id (absent: a shared plan).
 * With `repeat` it comes back; lib/recurrence.ts works out on which days. Generated from
 * the API: see `pnpm generate:types`.
 */
export type CalendarEvent = Schema<'CalendarEvent'>

/** The parts of an event the user fills in; '' counts as absent */
export type EventFields = Omit<CalendarEvent, 'id' | 'skippedDates' | 'repeat'> & {
  repeat?: CalendarEvent['repeat'] | ''
}

/**
 * Something to do: `date` is the day to do it by, `remindAt` and `doneAt` are moments in unix
 * seconds, `personId` who does it (absent: a shared task).
 */
export type Task = Schema<'Task'>

/** The parts of a task the user fills in; '' counts as absent */
export type TaskFields = Omit<Task, 'id' | 'doneAt'>

/** A plan as it is on one of its days */
export interface EventOnDay extends CalendarEvent {
  /** The first day of this time: `date`, or a later one when it repeats */
  start: string
  /** Which of its days this is, from 1, and how many there are */
  dayNumber: number
  dayCount: number
}
