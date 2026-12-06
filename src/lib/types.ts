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
}
