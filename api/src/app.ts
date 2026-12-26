/**
 * The HTTP API: every domain's routes in one app, plus the OpenAPI spec generated from
 * them and the docs page.
 */
import { createRoute, z } from '@hono/zod-openapi'
import { Scalar } from '@scalar/hono-api-reference'

import pkg from '../package.json' with { type: 'json' }
import { authRoutes } from './auth/routes.ts'
import { SESSION_COOKIE } from './auth/session.ts'
import { calendarRoutes } from './calendar/routes.ts'
import { peopleRoutes } from './people/routes.ts'
import { pushRoutes } from './push/routes.ts'
import { AppError } from './shared/errors.ts'
import { createRouter } from './shared/router.ts'
import { taskRoutes } from './tasks/routes.ts'

const HealthResponse = z
  .object({
    status: z.string().openapi({ description: 'Always "ok" when the server answers' }),
    serverVersion: z.string().openapi({ description: 'The server version, from package.json' }),
  })
  .openapi('HealthResponse', { description: 'Whether the server is up, and which version is running' })

const healthRoutes = createRouter().openapi(
  createRoute({
    method: 'get',
    path: '/health',
    operationId: 'health',
    tags: ['system'],
    summary: 'Check that the server is running',
    responses: {
      200: {
        description: 'The server is running',
        content: { 'application/json': { schema: HealthResponse } },
      },
    },
  }),
  (c) => c.json({ status: 'ok', serverVersion: pkg.version }, 200),
)

const api = createRouter()
  .route('/', healthRoutes)
  .route('/', authRoutes)
  .route('/', calendarRoutes)
  .route('/', peopleRoutes)
  .route('/', taskRoutes)
  .route('/', pushRoutes)

export const app = createRouter().route('/api', api)

// Describes the session cookie in the spec, so routes with `security: [{ session: [] }]`
// show that they need a login.
app.openAPIRegistry.registerComponent('securitySchemes', 'session', {
  type: 'apiKey',
  in: 'cookie',
  name: SESSION_COOKIE,
})

const specInfo = {
  openapi: '3.1.0',
  info: {
    title: 'Mano API',
    description: 'Backend for Mano, our shared calendar and tasks',
    version: pkg.version,
  },
}

/** The spec on its own, for `node src/main.ts openapi`. Needs no database. */
export function openapiSpec() {
  return app.getOpenAPI31Document(specInfo)
}

app.doc31('/api/openapi.json', specInfo)
app.get('/api/docs', Scalar({ url: '/api/openapi.json', pageTitle: 'Mano API' }))

app.onError((error, c) => {
  if (error instanceof AppError) {
    return c.json({ message: error.message }, error.status)
  }
  // Anything unexpected (database broken, a bug, ...): logged, never shown in detail
  console.error(error)
  return c.json({ message: 'Something went wrong' }, 500)
})

app.notFound((c) => c.json({ message: 'Not found' }, 404))
