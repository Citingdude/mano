/**
 * The people in the calendar: who a plan is for (Glenn, Lieselotte, later the children).
 *
 * Apart from users, who can log in: a child is a person without a login, and a login
 * needn't be a person. A user may be linked to their person (`users.person_id`). This is
 * the only file that writes SQL for the `people` table.
 */
import { z } from '@hono/zod-openapi'

import { now } from '../shared/clock.ts'
import { db } from '../shared/db.ts'

/** A person, as the API returns it */
export const Person = z
  .object({
    id: z.string().openapi({ description: 'Stored on their plans, e.g. "glenn"' }),
    name: z.string().openapi({ description: 'Display name' }),
    color: z.string().openapi({
      description: 'For their plans and avatar, `#rrggbb`',
      example: '#3b82f6',
    }),
  })
  .openapi('Person', { description: 'Someone a plan can be for' })

export type Person = z.infer<typeof Person>

/** Whether `id` can be a person id: lowercase letters, digits and - */
export function isValidPersonId(id: string): boolean {
  return /^[a-z0-9-]{1,32}$/.test(id)
}

/** Whether `color` is a `#rrggbb` colour */
export function isValidColor(color: string): boolean {
  return /^#[0-9a-f]{6}$/i.test(color)
}

/** Everyone, in the order the app shows them */
export function listPeople(): Person[] {
  return db()
    .prepare('SELECT id, name, color FROM people ORDER BY sort_order, id')
    .all() as Person[]
}

/** The ids of all people: who an event may belong to */
export function personIds(): Set<string> {
  const rows = db().prepare('SELECT id FROM people').all() as { id: string }[]
  return new Set(rows.map((row) => row.id))
}

/** Adds a person after everyone else. Throws when the id is taken. */
export function addPerson(id: string, name: string, color: string) {
  db()
    .prepare(
      `INSERT INTO people (id, name, color, sort_order, created_at)
       VALUES (?, ?, ?, (SELECT coalesce(max(sort_order), 0) + 1 FROM people), ?)`,
    )
    .run(id, name, color.toLowerCase(), now())
}
