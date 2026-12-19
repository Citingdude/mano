/**
 * The migration that split people from users (0004), on a database as it was before: users
 * who were also the people on their plans.
 */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'
import { test } from 'node:test'

const migration = (file: string) =>
  readFileSync(new URL(`../../migrations/${file}`, import.meta.url), 'utf8')

/** Rows as plain objects: node:sqlite gives them without a prototype */
const plain = (rows: unknown[]) => rows.map((row) => ({ ...(row as object) }))

test('keeps every plan and makes the users people', () => {
  const db = new DatabaseSync(':memory:')
  db.exec('PRAGMA foreign_keys = ON')
  db.exec(migration('0001_users_and_sessions.sql'))
  db.exec(migration('0002_calendar.sql'))

  db.exec(`INSERT INTO users (id, name, password_hash, created_at) VALUES
    ('glenn', 'Glenn', 'x', 1), ('lieselotte', 'Lieselotte', 'x', 2)`)
  db.exec(`INSERT INTO events
      (id, date, title, time, person_id, created_at, created_by, updated_at, updated_by)
    VALUES
      ('a', '2026-12-24', 'Kerst', NULL, NULL, 1, 'glenn', 1, 'glenn'),
      ('b', '2026-12-25', 'Werk', '08:00', 'lieselotte', 2, 'lieselotte', 3, 'glenn')`)
  const before = db.prepare('SELECT * FROM events ORDER BY id').all()

  db.exec('BEGIN')
  db.exec(migration('0004_people.sql'))
  db.exec('COMMIT')

  assert.deepEqual(db.prepare('SELECT * FROM events ORDER BY id').all(), before)
  assert.deepEqual(plain(db.prepare('SELECT id, name, color, sort_order FROM people').all()), [
    { id: 'glenn', name: 'Glenn', color: '#3b82f6', sort_order: 1 },
    { id: 'lieselotte', name: 'Lieselotte', color: '#ec4899', sort_order: 2 },
  ])
  assert.deepEqual(plain(db.prepare('SELECT id, person_id FROM users ORDER BY id').all()), [
    { id: 'glenn', person_id: 'glenn' },
    { id: 'lieselotte', person_id: 'lieselotte' },
  ])
  assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(), [])

  // Plans now point at people: one without a login is fine, an unknown one is refused
  db.exec(`INSERT INTO people (id, name, color, sort_order, created_at)
    VALUES ('kid', 'Kid', '#10b981', 3, 4)`)
  db.exec(`INSERT INTO events (id, date, title, person_id, created_at, updated_at)
    VALUES ('c', '2026-12-26', 'Zwemles', 'kid', 4, 4)`)
  assert.throws(() =>
    db.exec(`INSERT INTO events (id, date, title, person_id, created_at, updated_at)
      VALUES ('d', '2026-12-26', 'x', 'nobody', 4, 4)`),
  )

  // Removing a person makes their plans shared, rather than deleting them
  db.exec("DELETE FROM people WHERE id = 'kid'")
  assert.deepEqual(
    { ...db.prepare("SELECT person_id FROM events WHERE id = 'c'").get() },
    {
      person_id: null,
    },
  )
})
