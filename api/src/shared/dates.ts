/**
 * Calendar dates and times of day, as validated schemas.
 *
 * Every request goes through these, so a handler that gets a date knows it's a real one
 * (no 2026-02-30) without checking again.
 */
import { z } from '@hono/zod-openapi'

/** Reads exactly the digits in `s` as a number; null if anything else is in there */
function number(s: string): number | null {
  return /^\d+$/.test(s) ? Number(s) : null
}

function isLeapYear(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0
}

export function isValidDate(s: string): boolean {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s)
  if (!match) return false
  const [year, month, day] = match.slice(1).map(Number) as [number, number, number]

  const daysInMonth = [31, isLeapYear(year) ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31]
  const days = daysInMonth[month - 1] // undefined for month 0 or 13+
  return days !== undefined && day >= 1 && day <= days
}

export function isValidTime(s: string): boolean {
  const [h, m, ...rest] = s.split(':')
  if (h?.length !== 2 || m?.length !== 2 || rest.length > 0) return false
  const hour = number(h)
  const minute = number(m)
  return hour !== null && minute !== null && hour < 24 && minute < 60
}

/** A calendar date, `YYYY-MM-DD` */
export const DateSchema = z
  .string()
  .refine(isValidDate, { error: (issue) => `not a valid date (YYYY-MM-DD): ${String(issue.input)}` })
  .openapi('Date', {
    format: 'date',
    description: 'A calendar date, `YYYY-MM-DD`',
    example: '2026-12-24',
  })

/** A time of day, `HH:MM` (24-hour) */
export const TimeSchema = z
  .string()
  .refine(isValidTime, { error: (issue) => `not a valid time (HH:MM): ${String(issue.input)}` })
  .openapi('Time', {
    pattern: String.raw`^\d{2}:\d{2}$`,
    description: 'A time of day, `HH:MM` (24-hour)',
    example: '18:30',
  })
