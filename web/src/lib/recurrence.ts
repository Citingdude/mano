/**
 * Which days a plan is on: plans can last several days and come back. Dates are YYYY-MM-DD
 * text throughout; the sums are done in UTC, so daylight saving can't shift a day.
 */
import type { CalendarEvent } from './types'

export type Repeat = NonNullable<CalendarEvent['repeat']>

/** The parts of a plan that say which days it's on */
export type PlanDays = Pick<
  CalendarEvent,
  'date' | 'endDate' | 'repeat' | 'repeatUntil' | 'skippedDates'
>

/** Every choice, in the order they're offered */
export const REPEAT_LABELS: Record<Repeat, string> = {
  weekly: 'Elke week',
  biweekly: 'Elke 2 weken',
  monthly: 'Elke maand',
  yearly: 'Elk jaar',
}

/** The most days a repeating plan can last, so it never overlaps itself (the API checks too) */
export const MAX_DAYS: Record<Repeat, number> = {
  weekly: 7,
  biweekly: 14,
  monthly: 28,
  yearly: 365,
}

const MS_PER_DAY = 86_400_000
const toDay = (date: string) => Date.parse(`${date}T00:00:00Z`) / MS_PER_DAY
const fromDay = (day: number) => new Date(day * MS_PER_DAY).toISOString().slice(0, 10)

export function addDays(date: string, days: number): string {
  return fromDay(toDay(date) + days)
}

/** Days from `from` to `to`; negative when `to` is earlier */
export function daysBetween(from: string, to: string): number {
  return toDay(to) - toDay(from)
}

/** Months since year 0, to count months between dates */
const monthNumber = (date: string) => Number(date.slice(0, 4)) * 12 + Number(date.slice(5, 7)) - 1

/** The same day of the month in another month, or its last day when it's shorter */
function inMonth(date: string, month: number): string {
  const d = new Date(0)
  // Day 0 of the next month: the last one of this month
  d.setUTCFullYear(Math.floor(month / 12), (month % 12) + 1, 0)
  d.setUTCDate(Math.min(Number(date.slice(8)), d.getUTCDate()))
  return d.toISOString().slice(0, 10)
}

/** The last time the plan starts on or before `day`, ignoring its end and skipped days */
function lastStart(plan: PlanDays, day: string): string {
  switch (plan.repeat) {
    case 'weekly':
    case 'biweekly': {
      const every = plan.repeat === 'weekly' ? 7 : 14
      return addDays(plan.date, Math.floor(daysBetween(plan.date, day) / every) * every)
    }
    case 'monthly':
    case 'yearly': {
      const every = plan.repeat === 'monthly' ? 1 : 12
      const first = monthNumber(plan.date)
      const month = first + Math.floor((monthNumber(day) - first) / every) * every
      const start = inMonth(plan.date, month)
      return start <= day ? start : inMonth(plan.date, month - every)
    }
    default:
      return plan.date
  }
}

/** The first day of the time that `day` is part of; null when the plan isn't on that day */
export function occurrenceOn(plan: PlanDays, day: string): string | null {
  if (day < plan.date) return null
  if (!plan.repeat) return day <= (plan.endDate ?? plan.date) ? plan.date : null

  const start = lastStart(plan, day)
  if (plan.repeatUntil && start > plan.repeatUntil) return null
  if (plan.skippedDates?.includes(start)) return null
  return daysBetween(start, day) <= daysBetween(plan.date, plan.endDate ?? plan.date) ? start : null
}

/**
 * Where one time of a repeating plan (`start`, its first day) goes when the whole plan
 * changes `from` one thing `to` another: from Tuesdays to Thursdays, it moves two days
 * along. Null when there's nothing that matches it.
 */
export function moveOccurrence(from: PlanDays, to: PlanDays, start: string): string | null {
  if (!to.repeat || from.repeat !== to.repeat) return null
  let moved: string
  if (to.repeat === 'weekly' || to.repeat === 'biweekly') {
    // Whole weeks don't count: a plan that starts a week later is still on the same days
    moved = addDays(start, daysBetween(from.date, to.date) % (to.repeat === 'weekly' ? 7 : 14))
  } else if (to.repeat === 'monthly') {
    moved = inMonth(to.date, monthNumber(start))
  } else {
    moved = inMonth(to.date, Number(start.slice(0, 4)) * 12 + (monthNumber(to.date) % 12))
  }
  return moved >= to.date ? moved : null
}
