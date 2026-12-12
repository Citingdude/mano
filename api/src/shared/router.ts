import { OpenAPIHono } from '@hono/zod-openapi'

import type { AuthEnv } from '../auth/middleware.ts'

/**
 * A router whose routes are registered in Hono *and* in the OpenAPI spec at once, so the
 * docs can't drift from the actual routes.
 *
 * Requests that don't match a route's schemas (body, path, query) are answered with a 400
 * and an `ErrorBody` naming the first problem, before the handler runs.
 */
export function createRouter() {
  return new OpenAPIHono<AuthEnv>({
    defaultHook: (result, c) => {
      if (result.success) return
      const issue = result.error.issues[0]
      const where = issue?.path.length ? `${issue.path.join('.')}: ` : ''
      return c.json({ message: `${where}${issue?.message ?? 'invalid request'}` }, 400)
    },
  })
}
