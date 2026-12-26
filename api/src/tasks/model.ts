/** What a task is, and the rules for it. No SQL and no HTTP in here. */
import { z } from '@hono/zod-openapi'

import { DateSchema } from '../shared/dates.ts'
import { checkItemId, checkPerson, validatedTitle } from '../shared/items.ts'

/** A moment in unix seconds; the maximum is the end of the year 9999 */
const Moment = z.number().int().nonnegative().max(253_402_300_799)

/** Everything about a task but its id */
export const taskFields = {
  title: z.string(),
  // The day to do it by; none means whenever. (Not as a description here: `.openapi()` on a
  // registered schema like Date would change the shared component.)
  date: DateSchema.optional(),
  personId: z
    .string()
    .optional()
    .openapi({ description: 'Who does it; none means a shared task' }),
  remindAt: Moment.optional().openapi({
    description: 'When to send a notification, in unix seconds; none means no reminder',
  }),
  doneAt: Moment.optional().openapi({
    description: 'When it was done, in unix seconds; none means still to do',
  }),
}

export const Task = z
  .object({
    id: z.string().openapi({ description: 'Made by the app, e.g. "mbx3k2a9f1"' }),
    ...taskFields,
  })
  .openapi('Task', { description: 'Something to do' })

export type Task = z.infer<typeof Task>

/**
 * Checks a task and tidies it up (trims the title). Throws an `AppError` when it can't be
 * stored. `people` are the person ids it may belong to (from `personIds`).
 */
export function validatedTask(task: Task, people: Set<string>): Task {
  checkItemId(task.id)
  checkPerson(task.personId, people)
  return { ...task, title: validatedTitle(task.title) }
}
