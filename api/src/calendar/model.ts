/**
 * What the calendar is made of, and the rules for it. No SQL and no HTTP in here, so this
 * is the place for unit tests of the rules.
 */
import { z } from '@hono/zod-openapi'

import { DateSchema, TimeSchema } from '../shared/dates.ts'
import { AppError } from '../shared/errors.ts'

const MAX_TITLE_CHARS = 200

/** More skipped days than anyone makes by hand (a weekly plan has 52 a year) */
const MAX_SKIPPED_DATES = 1000

/**
 * How often a plan can come back, with the fewest days between two starts. A plan must be
 * shorter than that, so it never overlaps itself.
 */
const REPEAT_DAYS = { weekly: 7, biweekly: 14, monthly: 28, yearly: 365 }

/** Everything about a plan but its id */
export const eventFields = {
  /** The first day (of a repeating plan: the first day of the first time) */
  date: DateSchema,
  // The last day, included; none means one day. (Not as a description here: `.openapi()` on
  // a registered schema like Date would change the shared component.)
  endDate: DateSchema.optional(),
  title: z.string(),
  // No time means "some time that day"
  time: TimeSchema.optional(),
  personId: z
    .string()
    .optional()
    .openapi({ description: 'Whose plan it is; none means a shared plan' }),
  repeat: z.enum(['weekly', 'biweekly', 'monthly', 'yearly']).optional().openapi({
    description:
      'How often it comes back; none means once. In a month without that day (the 31st), ' +
      "it's on the last day.",
  }),
  // No new ones start after this day; none means it never stops
  repeatUntil: DateSchema.optional(),
  skippedDates: z
    .array(DateSchema)
    .optional()
    .openapi({ description: 'First days of the times a repeating plan is left out' }),
}

/** A plan: on one day or several, once or repeating */
export const CalendarEvent = z
  .object({
    id: z.string().openapi({ description: 'Made by the app, e.g. "mbx3k2a9f1"' }),
    ...eventFields,
  })
  .openapi('CalendarEvent', { description: 'A plan: on one day or several, once or repeating' })

export type CalendarEvent = z.infer<typeof CalendarEvent>

/** Ids made by the app: letters, digits, - and _ */
function checkEventId(id: string) {
  if (!/^[A-Za-z0-9_-]{1,64}$/.test(id)) {
    throw AppError.badRequest(`not a valid event id: ${id}`)
  }
}

/** Shift type ids from the app: lowercase letters, digits and - */
export function checkShiftTypeId(id: string) {
  if (!/^[a-z0-9-]{1,32}$/.test(id)) {
    throw AppError.badRequest(`not a valid shift type id: ${id}`)
  }
}

const dayNumber = (date: string) => Date.parse(`${date}T00:00:00Z`) / 86_400_000

/** Checks the end date and the repetition, and leaves out what says nothing */
function validatedDays(event: CalendarEvent) {
  const { date, endDate, repeat, repeatUntil, skippedDates } = event
  if (endDate !== undefined && endDate < date) {
    throw AppError.badRequest('the end date is before the date')
  }
  const lasting = endDate !== undefined && endDate > date ? { endDate } : {}
  // Without a repetition the other two mean nothing
  if (!repeat) return lasting

  if (endDate !== undefined && dayNumber(endDate) - dayNumber(date) >= REPEAT_DAYS[repeat]) {
    throw AppError.badRequest(`too long to repeat ${repeat}`)
  }
  if (repeatUntil !== undefined && repeatUntil < date) {
    throw AppError.badRequest('the repetition ends before the date')
  }
  const skipped = [...new Set(skippedDates)].sort()
  if (skipped.length > MAX_SKIPPED_DATES) {
    throw AppError.badRequest(`more than ${MAX_SKIPPED_DATES} skipped dates`)
  }
  return {
    ...lasting,
    repeat,
    ...(repeatUntil !== undefined && { repeatUntil }),
    ...(skipped.length > 0 && { skippedDates: skipped }),
  }
}

/**
 * Checks an event and tidies it up (trims the title), the way the app does. Gives back the
 * cleaned-up event; throws an `AppError` when it can't be stored.
 *
 * `people` are the person ids an event may belong to (from `personIds`).
 */
export function validated(event: CalendarEvent, people: Set<string>): CalendarEvent {
  checkEventId(event.id)

  const title = event.title.trim()
  if (title === '') {
    throw AppError.badRequest('the title is empty')
  }
  // Count characters, not UTF-16 code units, so an emoji counts as one
  if ([...title].length > MAX_TITLE_CHARS) {
    throw AppError.badRequest(`the title is longer than ${MAX_TITLE_CHARS} characters`)
  }

  if (event.personId !== undefined && !people.has(event.personId)) {
    throw AppError.badRequest(`there is no person ${event.personId}`)
  }
  return {
    id: event.id,
    date: event.date,
    title,
    ...(event.time !== undefined && { time: event.time }),
    ...(event.personId !== undefined && { personId: event.personId }),
    ...validatedDays(event),
  }
}
