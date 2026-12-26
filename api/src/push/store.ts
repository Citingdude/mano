/** The `push_subscriptions` and `push_keys` tables. The only place that writes SQL for them. */
import { generateVAPIDKeys } from 'web-push'

import { hashToken } from '../auth/session.ts'
import { now } from '../shared/clock.ts'
import { db, transaction } from '../shared/db.ts'
import type { Device } from './send.ts'

/** This server's VAPID keys, made the first time they're needed */
export function pushKeys(): { publicKey: string; privateKey: string } {
  const select = 'SELECT public_key AS publicKey, private_key AS privateKey FROM push_keys'
  const existing = db().prepare(select).get()
  if (existing) return existing as { publicKey: string; privateKey: string }

  const keys = generateVAPIDKeys()
  db()
    .prepare('INSERT INTO push_keys (id, public_key, private_key) VALUES (1, ?, ?)')
    .run(keys.publicKey, keys.privateKey)
  return keys
}

/** Makes the device logged in with `token` get notifications, at this subscription only */
export function saveDevice(token: string, device: Device) {
  const session = hashToken(token)
  transaction(() => {
    // The same device after logging in again has a new session but the same endpoint
    db()
      .prepare('DELETE FROM push_subscriptions WHERE session_hash = ? OR endpoint = ?')
      .run(session, device.endpoint)
    db()
      .prepare(
        `INSERT INTO push_subscriptions (session_hash, endpoint, p256dh, auth, created_at)
         VALUES (?, ?, ?, ?, ?)`,
      )
      .run(session, device.endpoint, device.p256dh, device.auth, now())
  })
}

/** Stops notifications on the device logged in with `token` */
export function removeSessionDevice(token: string) {
  db().prepare('DELETE FROM push_subscriptions WHERE session_hash = ?').run(hashToken(token))
}

/** Removes a subscription that the push service says no longer exists */
export function removeDevice(endpoint: string) {
  db().prepare('DELETE FROM push_subscriptions WHERE endpoint = ?').run(endpoint)
}

/**
 * The logged-in devices to notify about something for `personId`: those of the login linked
 * to that person. For something shared, or for someone without a login (a child): everyone's.
 */
export function devicesFor(personId: string | undefined): Device[] {
  return db()
    .prepare(
      `SELECT push.endpoint, push.p256dh, push.auth
       FROM push_subscriptions AS push
       JOIN sessions ON sessions.token_hash = push.session_hash
       JOIN users ON users.id = sessions.user_id
       WHERE sessions.expires_at > ?1
         AND (users.person_id = ?2
              OR NOT EXISTS (SELECT 1 FROM users WHERE person_id = ?2))`,
    )
    .all(now(), personId ?? null) as Device[]
}
