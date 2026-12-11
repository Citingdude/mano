/**
 * `requireUser`: who is making the request.
 *
 * Put it in a route's `middleware` and the handler only runs for a logged-in user, who it
 * can then read with `c.var.user`. Without a valid session the request stops here with a 401.
 */
import { getCookie } from 'hono/cookie'
import { createMiddleware } from 'hono/factory'

import { AppError } from '../shared/errors.ts'
import type { User } from '../users/users.ts'
import { SESSION_COOKIE, findSessionUser } from './session.ts'

/** What `requireUser` gives the handlers after it */
export type AuthEnv = {
  Variables: {
    user: User
    /** The session token from the cookie */
    token: string
  }
}

export const requireUser = createMiddleware<AuthEnv>(async (c, next) => {
  const token = getCookie(c, SESSION_COOKIE)
  const user = token ? findSessionUser(token) : null
  if (!token || !user) throw AppError.unauthorized()

  c.set('user', user)
  c.set('token', token)
  await next()
})
