/** The people endpoint: who plans can be for. */
import { createRoute, z } from '@hono/zod-openapi'

import { requireUser } from '../auth/middleware.ts'
import { errorResponse } from '../shared/errors.ts'
import { createRouter } from '../shared/router.ts'
import { Person, listPeople } from './people.ts'

export const peopleRoutes = createRouter().openapi(
  createRoute({
    method: 'get',
    path: '/people',
    operationId: 'list_people',
    tags: ['people'],
    summary: 'The people in the calendar',
    description: 'Everyone a plan can be for, in the order the app shows them.',
    middleware: [requireUser],
    security: [{ session: [] }],
    responses: {
      200: {
        description: 'The people',
        content: { 'application/json': { schema: z.array(Person) } },
      },
      401: errorResponse('Not logged in'),
    },
  }),
  (c) => c.json(listPeople(), 200),
)
