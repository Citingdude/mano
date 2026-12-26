/**
 * The calendar endpoints, and the JSON shapes they take and give.
 *
 * Every endpoint has `requireUser`, so all of them need a login. Both users see and change
 * the same calendar.
 */
import { createRoute, z } from '@hono/zod-openapi'

import { requireUser } from '../auth/middleware.ts'
import { transaction } from '../shared/db.ts'
import { DateSchema } from '../shared/dates.ts'
import { AppError, errorResponse } from '../shared/errors.ts'
import { createRouter } from '../shared/router.ts'
import { personIds } from '../people/people.ts'
import { Task, validatedTask } from '../tasks/model.ts'
import { saveTask } from '../tasks/store.ts'
import { CalendarEvent, checkShiftTypeId, eventFields, validated } from './model.ts'
import * as store from './store.ts'

// ---- Request and response bodies ----

const ShiftsByDate = z
  .record(DateSchema, z.string())
  .openapi({ description: 'Date → shift type id' })

const EventInput = z
  .object(eventFields)
  .openapi('EventInput', { description: "An event's fields; the id is in the URL" })

const CalendarData = z
  .object({
    shifts: ShiftsByDate,
    events: z
      .array(CalendarEvent)
      .openapi({ description: 'Sorted by date, then time (untimed first)' }),
  })
  .openapi('CalendarData', { description: 'Everything in the calendar (or in the requested range)' })

const Shift = z
  .object({ date: DateSchema, shiftTypeId: z.string() })
  .openapi('Shift', { description: "A day's shift" })

const SetShiftRequest = z
  .object({
    shiftTypeId: z.string().openapi({ description: 'A shift type id from the app, e.g. "vroege"' }),
  })
  .openapi('SetShiftRequest')

// The file also has `shiftTypes`: those live in the app, so the schema leaves it out (and
// zod drops it while parsing).
const ImportRequest = z
  .object({
    version: z.number().int().nonnegative().openapi({ description: 'Must be 1' }),
    shifts: ShiftsByDate,
    events: z.array(CalendarEvent),
    tasks: z
      .array(Task)
      .optional()
      .openapi({ description: 'Missing in exports from before there were tasks' }),
  })
  .openapi('ImportRequest', { description: 'An export file from the app (the Exporteren menu item)' })

const ImportResult = z
  .object({
    shifts: z.number().int().nonnegative(),
    events: z.number().int().nonnegative(),
    tasks: z.number().int().nonnegative(),
  })
  .openapi('ImportResult', { description: 'How much an import stored' })

const DateParam = z.object({
  date: DateSchema.openapi({ param: { name: 'date', in: 'path', description: 'The day' } }),
})

const IdParam = z.object({
  id: z.string().openapi({ param: { name: 'id', in: 'path', description: 'The event id' } }),
})

// Both ends are included and optional
const CalendarQuery = z.object({
  from: DateSchema.optional().openapi({
    param: { name: 'from', in: 'query', description: 'First date, e.g. 2026-12-01' },
  }),
  to: DateSchema.optional().openapi({
    param: { name: 'to', in: 'query', description: 'Last date, e.g. 2026-12-31' },
  }),
})

const json = <T extends z.ZodType>(schema: T, description: string) => ({
  description,
  content: { 'application/json': { schema } },
})

/** What every calendar route shares */
const calendarRoute = {
  tags: ['calendar'],
  middleware: [requireUser],
  security: [{ session: [] }],
}

const notLoggedIn = errorResponse('Not logged in')

// ---- Endpoints ----

export const calendarRoutes = createRouter()
  .openapi(
    createRoute({
      ...calendarRoute,
      method: 'get',
      path: '/calendar',
      operationId: 'get_calendar',
      summary: 'Get the calendar',
      description:
        'Shifts and events, optionally limited to a range of dates. A repeating event comes ' +
        'once, with its first date, when the range is anywhere between its start and end.',
      request: { query: CalendarQuery },
      responses: { 200: json(CalendarData, 'The calendar'), 401: notLoggedIn },
    }),
    (c) => {
      const { from, to } = c.req.valid('query')
      return c.json(
        { shifts: store.shiftsBetween(from, to), events: store.eventsBetween(from, to) },
        200,
      )
    },
  )
  .openapi(
    createRoute({
      ...calendarRoute,
      method: 'put',
      path: '/shifts/{date}',
      operationId: 'set_shift',
      summary: "Set a day's shift",
      request: {
        params: DateParam,
        body: { required: true, content: { 'application/json': { schema: SetShiftRequest } } },
      },
      responses: {
        200: json(Shift, 'Saved'),
        400: errorResponse('Invalid date or shift type'),
        401: notLoggedIn,
      },
    }),
    (c) => {
      const { date } = c.req.valid('param')
      const { shiftTypeId } = c.req.valid('json')
      checkShiftTypeId(shiftTypeId)

      store.saveShift(date, shiftTypeId, c.var.user.id)
      return c.json({ date, shiftTypeId }, 200)
    },
  )
  .openapi(
    createRoute({
      ...calendarRoute,
      method: 'delete',
      path: '/shifts/{date}',
      operationId: 'delete_shift',
      summary: "Clear a day's shift",
      description: "Succeeds when the day has no shift too, so it's safe to repeat.",
      request: { params: DateParam },
      responses: { 204: { description: 'Cleared' }, 401: notLoggedIn },
    }),
    (c) => {
      store.deleteShift(c.req.valid('param').date)
      return c.body(null, 204)
    },
  )
  .openapi(
    createRoute({
      ...calendarRoute,
      method: 'put',
      path: '/events/{id}',
      operationId: 'put_event',
      summary: 'Save an event',
      description:
        'Creates the event, or replaces it if the id exists. The app makes the id, so it can ' +
        'show the event right away and safely retry, and undo puts a removed event back.',
      request: {
        params: IdParam,
        body: { required: true, content: { 'application/json': { schema: EventInput } } },
      },
      responses: {
        200: json(CalendarEvent, 'Saved; the title comes back trimmed'),
        400: errorResponse('Invalid event'),
        401: notLoggedIn,
      },
    }),
    (c) => {
      const { id } = c.req.valid('param')
      const event = validated({ id, ...c.req.valid('json') }, personIds())

      store.saveEvent(event, c.var.user.id)
      return c.json(event, 200)
    },
  )
  .openapi(
    createRoute({
      ...calendarRoute,
      method: 'delete',
      path: '/events/{id}',
      operationId: 'delete_event',
      summary: 'Remove an event',
      description: "Succeeds when the event doesn't exist too, so it's safe to repeat.",
      request: { params: IdParam },
      responses: { 204: { description: 'Removed' }, 401: notLoggedIn },
    }),
    (c) => {
      store.deleteEvent(c.req.valid('param').id)
      return c.body(null, 204)
    },
  )
  .openapi(
    createRoute({
      ...calendarRoute,
      method: 'post',
      path: '/import',
      operationId: 'import',
      summary: 'Import an export file',
      description:
        "Merges it into the calendar the way the app does: on the same day the file's shift " +
        'wins, events and tasks are combined by id, nothing is deleted. All or nothing: when one item ' +
        'is invalid, nothing is stored.',
      request: {
        body: { required: true, content: { 'application/json': { schema: ImportRequest } } },
      },
      responses: {
        200: json(ImportResult, 'Imported'),
        400: errorResponse('Invalid file; nothing was stored'),
        401: notLoggedIn,
      },
    }),
    (c) => {
      const file = c.req.valid('json')
      if (file.version !== 1) {
        throw AppError.badRequest(`unknown export version ${file.version}`)
      }

      // Check everything before storing anything
      const shifts = Object.entries(file.shifts)
      for (const [, typeId] of shifts) checkShiftTypeId(typeId)
      const people = personIds()
      const events = file.events.map((event) => validated(event, people))
      const tasks = (file.tasks ?? []).map((task) => validatedTask(task, people))

      const userId = c.var.user.id
      transaction(() => {
        for (const [date, typeId] of shifts) store.saveShift(date, typeId, userId)
        for (const event of events) store.saveEvent(event, userId)
        for (const task of tasks) saveTask(task, userId)
      })

      console.info(
        `${userId} imported ${shifts.length} shifts, ${events.length} events and ${tasks.length} tasks`,
      )
      return c.json({ shifts: shifts.length, events: events.length, tasks: tasks.length }, 200)
    },
  )
