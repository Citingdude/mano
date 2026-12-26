/**
 * Sessions: the `sessions` table and the tokens it stores.
 *
 * The cookie holds a random token; the database only stores its SHA-256 hash, so a leaked
 * database can't be used to log in.
 */
import { createHash, randomBytes } from 'node:crypto'

import { now } from '../shared/clock.ts'
import { db } from '../shared/db.ts'
import { type User, type UserRow, toUser } from '../users/users.ts'

/** Name of the cookie that holds the session token */
export const SESSION_COOKIE = 'mano_session'

/**
 * How long a login lasts. Opening the app extends it (see the `me` endpoint), so in
 * practice you only log in again after this long without using the app.
 */
export const SESSION_DAYS = 90
const SESSION_SECONDS = SESSION_DAYS * 24 * 60 * 60

/**
 * What we store instead of the token itself. No salt or slow hash needed here (unlike
 * passwords): the token is already 256 random bits, so it can't be guessed, and a fast
 * hash keeps every request cheap.
 */
export function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex')
}

/** Starts a session for `userId` and returns the token for the cookie. */
export function createSession(userId: string): string {
  const token = randomBytes(32).toString('hex')
  const time = now()

  // Tidy up while we're here: drop sessions that have run out
  db().prepare('DELETE FROM sessions WHERE expires_at <= ?').run(time)
  db()
    .prepare(
      'INSERT INTO sessions (token_hash, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)',
    )
    .run(hashToken(token), userId, time, time + SESSION_SECONDS)

  return token
}

/** Pushes a session's expiry back to a full `SESSION_DAYS` from now. */
export function extendSession(token: string) {
  db()
    .prepare('UPDATE sessions SET expires_at = ? WHERE token_hash = ?')
    .run(now() + SESSION_SECONDS, hashToken(token))
}

/** Ends a session (logging out). Does nothing if it doesn't exist. */
export function endSession(token: string) {
  db().prepare('DELETE FROM sessions WHERE token_hash = ?').run(hashToken(token))
}

/** Ends all of a user's sessions, logging out every device (after a password change). */
export function endAllSessions(userId: string) {
  db().prepare('DELETE FROM sessions WHERE user_id = ?').run(userId)
}

/** Ends all of a user's sessions but `keepToken`'s: every other device is logged out. */
export function endOtherSessions(userId: string, keepToken: string) {
  db()
    .prepare('DELETE FROM sessions WHERE user_id = ? AND token_hash != ?')
    .run(userId, hashToken(keepToken))
}

/** The user a token belongs to, if the session exists and hasn't run out */
export function findSessionUser(token: string): User | null {
  const row = db()
    .prepare(
      `SELECT users.id, users.name, users.person_id
       FROM sessions JOIN users ON users.id = sessions.user_id
       WHERE sessions.token_hash = ? AND sessions.expires_at > ?`,
    )
    .get(hashToken(token), now()) as UserRow | undefined
  return row ? toUser(row) : null
}
