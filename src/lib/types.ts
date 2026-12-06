export interface ShiftType {
  id: string
  code: string
  label: string
  bg: string
  fg: string
}

export interface CalendarEvent {
  id: string
  date: string // YYYY-MM-DD
  title: string
  /** Wall-clock time HH:MM; absent means no set time */
  time?: string
  /** Person id (see lib/people); absent means a shared plan */
  personId?: string
}

/** The parts of an event the user fills in */
export type EventFields = Pick<CalendarEvent, 'title' | 'time' | 'personId'>
