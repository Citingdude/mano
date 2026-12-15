/** The login endpoints: log in, log out, who am I, and changing your password. */
import { createRoute, z } from '@hono/zod-openapi'
import type { Context } from 'hono'
import { deleteCookie, getCookie, setCookie } from 'hono/cookie'

import { createRouter } from '../shared/router.ts'
import { AppError, errorResponse } from '../shared/errors.ts'
import {
  MIN_PASSWORD_CHARS,
  User,
  hashPassword,
  isLongEnough,
  setPasswordHash,
  verifyLogin,
} from '../users/users.ts'
import { requireUser } from './middleware.ts'
import {
  SESSION_COOKIE,
  SESSION_DAYS,
  createSession,
  endOtherSessions,
  endSession,
  extendSession,
} from './session.ts'

const LoginRequest = z
  .object({ username: z.string(), password: z.string() })
  .openapi('LoginRequest', { description: 'Username and password' })

const ChangePasswordRequest = z
  .object({
    currentPassword: z.string(),
    newPassword: z.string().openapi({
      description: `At least ${MIN_PASSWORD_CHARS} characters`,
      minLength: MIN_PASSWORD_CHARS,
    }),
  })
  .openapi('ChangePasswordRequest', { description: 'The current password and the new one' })

/**
 * Sets the session cookie.
 *
 * - `httpOnly`: JavaScript can't read it, so injected scripts can't steal the session.
 * - `sameSite: 'Lax'`: other sites can't make requests that carry it (against CSRF).
 * - `secure`: only sent over HTTPS. Off in development (`pnpm dev` sets
 *   NODE_ENV=development), so it works on http://localhost in every browser.
 */
function setSessionCookie(c: Context, token: string) {
  setCookie(c, SESSION_COOKIE, token, {
    path: '/',
    httpOnly: true,
    sameSite: 'Lax',
    secure: process.env.NODE_ENV !== 'development',
    maxAge: SESSION_DAYS * 24 * 60 * 60,
  })
}

const userResponse = (description: string) => ({
  description,
  content: { 'application/json': { schema: User } },
})

export const authRoutes = createRouter()
  .openapi(
    createRoute({
      method: 'post',
      path: '/auth/login',
      operationId: 'login',
      tags: ['auth'],
      summary: 'Log in',
      description: 'Sets the session cookie and returns the user.',
      request: {
        body: { required: true, content: { 'application/json': { schema: LoginRequest } } },
      },
      responses: {
        200: userResponse('Logged in'),
        401: errorResponse('Wrong username or password'),
      },
    }),
    async (c) => {
      const body = c.req.valid('json')
      const username = body.username.trim().toLowerCase()

      const user = await verifyLogin(username, body.password)
      if (!user) throw AppError.invalidCredentials()

      setSessionCookie(c, createSession(user.id))
      console.info(`${username} logged in`)
      return c.json(user, 200)
    },
  )
  .openapi(
    createRoute({
      method: 'post',
      path: '/auth/logout',
      operationId: 'logout',
      tags: ['auth'],
      summary: 'Log out',
      description: 'Ends the session and clears the cookie. Always succeeds, even without a session.',
      responses: { 204: { description: 'Logged out' } },
    }),
    (c) => {
      const token = getCookie(c, SESSION_COOKIE)
      if (token) endSession(token)
      // Removing must use the same path the cookie was set with
      deleteCookie(c, SESSION_COOKIE, { path: '/' })
      return c.body(null, 204)
    },
  )
  .openapi(
    createRoute({
      method: 'get',
      path: '/auth/me',
      operationId: 'me',
      tags: ['auth'],
      summary: 'The logged-in user',
      description: 'The app calls this when it opens, which also extends the session.',
      middleware: [requireUser],
      security: [{ session: [] }],
      responses: {
        200: userResponse('The logged-in user'),
        401: errorResponse('Not logged in'),
      },
    }),
    (c) => {
      extendSession(c.var.token)
      // Send the cookie again so the browser's expiry moves along with the database's
      setSessionCookie(c, c.var.token)
      return c.json(c.var.user, 200)
    },
  )
  .openapi(
    createRoute({
      method: 'put',
      path: '/auth/password',
      operationId: 'changePassword',
      tags: ['auth'],
      summary: 'Change your password',
      description:
        'Needs the current password. Logs out every other device; this one stays logged in.',
      middleware: [requireUser],
      security: [{ session: [] }],
      request: {
        body: {
          required: true,
          content: { 'application/json': { schema: ChangePasswordRequest } },
        },
      },
      responses: {
        204: { description: 'Password changed' },
        400: errorResponse('The new password is too short'),
        401: errorResponse('Not logged in'),
        403: errorResponse('Wrong current password'),
      },
    }),
    async (c) => {
      const { currentPassword, newPassword } = c.req.valid('json')
      const { id } = c.var.user

      if (!(await verifyLogin(id, currentPassword))) throw AppError.wrongPassword()
      if (!isLongEnough(newPassword)) {
        throw AppError.badRequest(`use at least ${MIN_PASSWORD_CHARS} characters`)
      }

      setPasswordHash(id, await hashPassword(newPassword))
      // Devices that knew the old password are logged out; whoever changed it stays in
      endOtherSessions(id, c.var.token)
      console.info(`${id} changed their password`)
      return c.body(null, 204)
    },
  )
