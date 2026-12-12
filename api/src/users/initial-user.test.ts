import assert from 'node:assert/strict'
import { test } from 'node:test'

// Before anything opens the database
process.env.MANO_DATABASE_URL = ':memory:'

const { ConfigError, ensureInitialUser } = await import('./initial-user.ts')
const { verifyLogin } = await import('./users.ts')

// The tests share one database and run in order: from no users to one.

test('does nothing without the variables', async () => {
  assert.equal(await ensureInitialUser({}), 'not-configured')
})

test('refuses half a configuration or a bad value', async () => {
  await assert.rejects(ensureInitialUser({ MANO_ADMIN_USERNAME: 'glenn' }), ConfigError)
  await assert.rejects(ensureInitialUser({ MANO_ADMIN_PASSWORD: 'long enough' }), ConfigError)
  await assert.rejects(
    ensureInitialUser({ MANO_ADMIN_USERNAME: 'glenn!', MANO_ADMIN_PASSWORD: 'long enough' }),
    ConfigError,
  )
  await assert.rejects(
    ensureInitialUser({ MANO_ADMIN_USERNAME: 'glenn', MANO_ADMIN_PASSWORD: 'short' }),
    ConfigError,
  )
})

test('creates the first user', async () => {
  const result = await ensureInitialUser({
    MANO_ADMIN_USERNAME: ' Glenn ',
    MANO_ADMIN_PASSWORD: 'correct horse',
    MANO_ADMIN_NAME: 'Glenn R',
  })
  assert.equal(result, 'created')
  assert.deepEqual(await verifyLogin('glenn', 'correct horse'), { id: 'glenn', name: 'Glenn R' })
})

test('leaves existing users alone', async () => {
  const result = await ensureInitialUser({
    MANO_ADMIN_USERNAME: 'glenn',
    MANO_ADMIN_PASSWORD: 'a new password',
  })
  assert.equal(result, 'users-exist')
  // The password from the environment didn't replace the stored one
  assert.equal(await verifyLogin('glenn', 'a new password'), null)
})
