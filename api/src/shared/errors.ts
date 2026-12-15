/**
 * How failures become HTTP responses.
 *
 * Handlers throw an `AppError` for anything the client did wrong; `app.onError` (in app.ts)
 * turns it into a JSON `ErrorBody`. Any other error is a bug or an outage: it's logged and
 * answered with a plain 500.
 */
import { z } from '@hono/zod-openapi'

export type ErrorStatus = 400 | 401 | 403

export class AppError extends Error {
  readonly status: ErrorStatus

  constructor(status: ErrorStatus, message: string) {
    super(message)
    this.status = status
  }

  /** No valid session cookie */
  static unauthorized() {
    return new AppError(401, 'Not logged in')
  }

  /** Login with a wrong username or password */
  static invalidCredentials() {
    return new AppError(401, 'Wrong username or password')
  }

  /**
   * The current password, when changing it, is wrong. A 403 rather than a 401: the app
   * treats every 401 as "the session is gone" and would log you out.
   */
  static wrongPassword() {
    return new AppError(403, 'Wrong current password')
  }

  /** Input that can't be used, with a message saying why */
  static badRequest(message: string) {
    return new AppError(400, message)
  }
}

/** The JSON body of every error response */
export const ErrorBody = z
  .object({
    message: z.string().openapi({
      description: 'What went wrong, in English (meant for developers, not for showing in the app)',
    }),
  })
  .openapi('ErrorBody', { description: 'The JSON body of every error response' })

/** For `responses` in a route definition */
export function errorResponse(description: string) {
  return { description, content: { 'application/json': { schema: ErrorBody } } }
}
