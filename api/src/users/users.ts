/**
 * The people who use the app: their accounts and passwords.
 *
 * Every user is also a "person" in the calendar (an event can belong to them). This is the
 * only file that writes SQL for the `users` table.
 */
import { z } from '@hono/zod-openapi'
import { hash, verify } from '@node-rs/argon2'

import { now } from '../shared/clock.ts'
import { db } from '../shared/db.ts'

/** The shortest password we accept */
export const MIN_PASSWORD_CHARS = 8

/** A logged-in user, as the API returns it */
export const User = z
  .object({
    id: z.string().openapi({
      description: 'Login name, also the person id used in the calendar (e.g. "glenn")',
    }),
    name: z.string().openapi({ description: 'Display name' }),
  })
  .openapi('User', { description: 'A logged-in user, as the API returns it' })

export type User = z.infer<typeof User>

/** Whether `id` can be a login name: lowercase letters, digits and - */
export function isValidId(id: string): boolean {
  return /^[a-z0-9-]+$/.test(id)
}

/** Whether a new password is long enough. Counts characters, not UTF-16 code units. */
export function isLongEnough(password: string): boolean {
  return [...password].length >= MIN_PASSWORD_CHARS
}

/**
 * Hashes a password with Argon2id and a fresh random salt, in the PHC string format
 * (`$argon2id$v=19$m=...$salt$hash`), so the parameters are stored with the hash.
 */
export function hashPassword(password: string): Promise<string> {
  return hash(password)
}

/** Adds a user. Throws when the id is taken. */
export function addUser(id: string, name: string, passwordHash: string) {
  db()
    .prepare('INSERT INTO users (id, name, password_hash, created_at) VALUES (?, ?, ?, ?)')
    .run(id, name, passwordHash, now())
}

/** Replaces a user's password hash. Returns false when there is no such user. */
export function setPasswordHash(id: string, passwordHash: string): boolean {
  const result = db()
    .prepare('UPDATE users SET password_hash = ? WHERE id = ?')
    .run(passwordHash, id)
  return result.changes > 0
}

/** The ids of all users: the people a calendar event can belong to */
export function userIds(): Set<string> {
  const rows = db().prepare('SELECT id FROM users').all() as { id: string }[]
  return new Set(rows.map((row) => row.id))
}

/**
 * Checks a login name and password. Gives the user when they match, null when the user
 * doesn't exist or the password is wrong (the caller shouldn't say which).
 *
 * Argon2 is slow on purpose (tens of milliseconds), which makes guessing passwords
 * expensive. `verify` runs it on a worker thread, so other requests aren't held up.
 */
export async function verifyLogin(id: string, password: string): Promise<User | null> {
  const row = db().prepare('SELECT name, password_hash FROM users WHERE id = ?').get(id) as
    | { name: string; password_hash: string }
    | undefined
  if (!row) return null

  const valid = await verify(row.password_hash, password).catch(() => false)
  return valid ? { id, name: row.name } : null
}
