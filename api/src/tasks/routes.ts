/** The task endpoints. Both users see and change the same tasks, like the calendar. */
import { createRoute, z } from '@hono/zod-openapi'

import { requireUser } from '../auth/middleware.ts'
import { personIds } from '../people/people.ts'
import { errorResponse } from '../shared/errors.ts'
import { createRouter } from '../shared/router.ts'
import { Task, taskFields, validatedTask } from './model.ts'
import * as store from './store.ts'

const TaskInput = z
  .object(taskFields)
  .openapi('TaskInput', { description: "A task's fields; the id is in the URL" })

const IdParam = z.object({
  id: z.string().openapi({ param: { name: 'id', in: 'path', description: 'The task id' } }),
})

/** What every task route shares */
const taskRoute = {
  tags: ['tasks'],
  middleware: [requireUser],
  security: [{ session: [] }],
}

const notLoggedIn = errorResponse('Not logged in')

export const taskRoutes = createRouter()
  .openapi(
    createRoute({
      ...taskRoute,
      method: 'get',
      path: '/tasks',
      operationId: 'list_tasks',
      summary: 'Get all tasks',
      description: 'Also the ones that are done.',
      responses: {
        200: {
          description: 'The tasks, oldest first',
          content: { 'application/json': { schema: z.array(Task) } },
        },
        401: notLoggedIn,
      },
    }),
    (c) => c.json(store.listTasks(), 200),
  )
  .openapi(
    createRoute({
      ...taskRoute,
      method: 'put',
      path: '/tasks/{id}',
      operationId: 'put_task',
      summary: 'Save a task',
      description:
        'Creates the task, or replaces it if the id exists; safe to repeat. A reminder that ' +
        'has already passed when it is saved is not sent.',
      request: {
        params: IdParam,
        body: { required: true, content: { 'application/json': { schema: TaskInput } } },
      },
      responses: {
        200: {
          description: 'Saved; the title comes back trimmed',
          content: { 'application/json': { schema: Task } },
        },
        400: errorResponse('Invalid task'),
        401: notLoggedIn,
      },
    }),
    (c) => {
      const { id } = c.req.valid('param')
      const task = validatedTask({ id, ...c.req.valid('json') }, personIds())

      store.saveTask(task, c.var.user.id)
      return c.json(task, 200)
    },
  )
  .openapi(
    createRoute({
      ...taskRoute,
      method: 'delete',
      path: '/tasks/{id}',
      operationId: 'delete_task',
      summary: 'Remove a task',
      description: "Succeeds when the task doesn't exist too, so it's safe to repeat.",
      request: { params: IdParam },
      responses: { 204: { description: 'Removed' }, 401: notLoggedIn },
    }),
    (c) => {
      store.deleteTask(c.req.valid('param').id)
      return c.body(null, 204)
    },
  )
