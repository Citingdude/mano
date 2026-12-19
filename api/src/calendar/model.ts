/**
 * What the calendar is made of, and the rules for it. No SQL and no HTTP in here, so this
 * is the place for unit tests of the rules.
 */
import { z } from '@hono/zod-openapi'

import { DateSchema, TimeSchema } from '../shared/dates.ts'
import { AppError } from '../shared/errors.ts'

const MAX_TITLE_CHARS = 200

/** A plan on a day */
export const CalendarEvent = z
  .object({
    id: z.string().openapi({ description: 'Made by the app, e.g. "mbx3k2a9f1"' }),
    date: DateSchema,
    title: z.string(),
    // No time means "some time that day". (Not as a description here: `.openapi()` on a
    // registered schema like Time would change the shared component.)
    time: TimeSchema.optional(),
    personId: z
      .string()
      .optional()
      .openapi({ description: 'Whose plan it is; none means a shared plan' }),
  })
  .openapi('CalendarEvent', { description: 'A plan on a day' })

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
  return { ...event, title }
}
