/** Turning notifications on and off for the device that makes the request. */
import { createRoute, z } from '@hono/zod-openapi'

import { requireUser } from '../auth/middleware.ts'
import { errorResponse } from '../shared/errors.ts'
import { createRouter } from '../shared/router.ts'
import { pushKeys, removeSessionDevice, saveDevice } from './store.ts'

const PushKey = z
  .object({ publicKey: z.string().openapi({ description: 'The VAPID public key, base64url' }) })
  .openapi('PushKey', { description: 'What a browser needs to subscribe to notifications' })

/** The parts of the browser's `PushSubscription.toJSON()` we need */
const PushSubscription = z
  .object({
    endpoint: z.url({ protocol: /^https$/ }).max(2000),
    keys: z.object({
      // Checked here, so sending never fails on them: a 65-byte point and 16 random bytes
      p256dh: z.string().regex(/^[A-Za-z0-9_-]{87}=?$/),
      auth: z.string().regex(/^[A-Za-z0-9_-]{22}(==)?$/),
    }),
  })
  .openapi('PushSubscription', { description: "A browser's push subscription" })

/** What every push route shares */
const pushRoute = {
  tags: ['push'],
  middleware: [requireUser],
  security: [{ session: [] }],
}

const notLoggedIn = errorResponse('Not logged in')

export const pushRoutes = createRouter()
  .openapi(
    createRoute({
      ...pushRoute,
      method: 'get',
      path: '/push/key',
      operationId: 'get_push_key',
      summary: 'The key to subscribe to notifications with',
      responses: {
        200: { description: 'The key', content: { 'application/json': { schema: PushKey } } },
        401: notLoggedIn,
      },
    }),
    (c) => c.json({ publicKey: pushKeys().publicKey }, 200),
  )
  .openapi(
    createRoute({
      ...pushRoute,
      method: 'put',
      path: '/push/subscription',
      operationId: 'put_push_subscription',
      summary: 'Turn on notifications on this device',
      description: 'They stop when this device is logged out. Safe to repeat.',
      request: {
        body: { required: true, content: { 'application/json': { schema: PushSubscription } } },
      },
      responses: {
        204: { description: 'Turned on' },
        400: errorResponse('Not a usable subscription'),
        401: notLoggedIn,
      },
    }),
    (c) => {
      const { endpoint, keys } = c.req.valid('json')
      saveDevice(c.var.token, { endpoint, ...keys })
      return c.body(null, 204)
    },
  )
  .openapi(
    createRoute({
      ...pushRoute,
      method: 'delete',
      path: '/push/subscription',
      operationId: 'delete_push_subscription',
      summary: 'Turn off notifications on this device',
      responses: { 204: { description: 'Turned off' }, 401: notLoggedIn },
    }),
    (c) => {
      removeSessionDevice(c.var.token)
      return c.body(null, 204)
    },
  )
