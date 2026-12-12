/**
 * The first user, from environment variables, so a fresh server can be logged into without
 * running `add-user` first:
 *
 * - MANO_ADMIN_USERNAME: login name, lowercase (e.g. glenn)
 * - MANO_ADMIN_PASSWORD: at least MIN_PASSWORD_CHARS characters
 * - MANO_ADMIN_NAME:     display name (optional; defaults to the login name)
 *
 * Only used while there are no users at all. Once anyone exists the variables are ignored,
 * so a password left in the environment never overwrites one changed later.
 */
import { db } from '../shared/db.ts'
import { MIN_PASSWORD_CHARS, addUser, hashPassword, isValidId } from './users.ts'

/** A setting that keeps the server from starting */
export class ConfigError extends Error {}

export type InitialUserResult = 'created' | 'users-exist' | 'not-configured'

export async function ensureInitialUser(
  env: NodeJS.ProcessEnv = process.env,
): Promise<InitialUserResult> {
  const username = env.MANO_ADMIN_USERNAME?.trim().toLowerCase() || undefined
  const password = env.MANO_ADMIN_PASSWORD || undefined
  const name = env.MANO_ADMIN_NAME?.trim() || username

  if (hasUsers()) return 'users-exist'
  if (!username && !password) return 'not-configured'

  // Half a configuration is a mistake: say so rather than start without a way to log in
  if (!username || !password) {
    throw new ConfigError('set both MANO_ADMIN_USERNAME and MANO_ADMIN_PASSWORD, or neither')
  }
  if (!isValidId(username)) {
    throw new ConfigError('MANO_ADMIN_USERNAME may only contain a-z, 0-9 and -')
  }
  if ([...password].length < MIN_PASSWORD_CHARS) {
    throw new ConfigError(`MANO_ADMIN_PASSWORD must have at least ${MIN_PASSWORD_CHARS} characters`)
  }

  addUser(username, name ?? username, await hashPassword(password))
  return 'created'
}

function hasUsers(): boolean {
  return db().prepare('SELECT 1 FROM users LIMIT 1').get() !== undefined
}
