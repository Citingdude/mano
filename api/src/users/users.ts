/**
 * The people who use the app: their accounts and passwords.
 *
 * A user is a login, not a person in the calendar: they may be linked to one
 * (`person_id`), but needn't be, and a person (a child) needn't have a login. This is the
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
    id: z.string().openapi({ description: 'Login name, e.g. "glenn"' }),
    name: z.string().openapi({ description: 'Display name' }),
    personId: z
      .string()
      .optional()
      .openapi({ description: 'Who this user is in the calendar; none for a login of its own' }),
  })
  .openapi('User', { description: 'A logged-in user, as the API returns it' })

export type User = z.infer<typeof User>

/** A `users` row as SQL gives it */
export type UserRow = { id: string; name: string; person_id: string | null }

/** A row as the API returns it: no person means the field is left out */
export function toUser(row: UserRow): User {
  return {
    id: row.id,
    name: row.name,
    ...(row.person_id !== null && { personId: row.person_id }),
  }
}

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

/**
 * Links a user to their person in the calendar (null: to none). Returns false when there
 * is no such user; throws when there is no such person.
 */
export function setUserPerson(id: string, personId: string | null): boolean {
  const result = db().prepare('UPDATE users SET person_id = ? WHERE id = ?').run(personId, id)
  return result.changes > 0
}

/**
 * Checks a login name and password. Gives the user when they match, null when the user
 * doesn't exist or the password is wrong (the caller shouldn't say which).
 *
 * Argon2 is slow on purpose (tens of milliseconds), which makes guessing passwords
 * expensive. `verify` runs it on a worker thread, so other requests aren't held up.
 */
export async function verifyLogin(id: string, password: string): Promise<User | null> {
  const row = db()
    .prepare('SELECT id, name, person_id, password_hash FROM users WHERE id = ?')
    .get(id) as (UserRow & { password_hash: string }) | undefined
  if (!row) return null

  const valid = await verify(row.password_hash, password).catch(() => false)
  return valid ? toUser(row) : null
}
