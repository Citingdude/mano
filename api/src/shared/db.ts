/**
 * The SQLite database, through Node's built-in `node:sqlite`.
 *
 * Its calls are synchronous. For a database file on the same machine that's fast, and it
 * makes transactions simple: nothing else runs between BEGIN and COMMIT.
 */
import { readdirSync, readFileSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'

import { now } from './clock.ts'

const MIGRATIONS_DIR = new URL('../../migrations/', import.meta.url)

let opened: DatabaseSync | undefined

/**
 * The database, opened (and brought up to date) on first use. The `openapi` command never
 * calls this, so printing the spec needs no database.
 *
 * The location comes from MANO_DATABASE_URL (a path, optionally prefixed with `sqlite:`),
 * default `mano.db` in the working directory. `:memory:` gives a throwaway database.
 */
export function db(): DatabaseSync {
  if (!opened) {
    const path = (process.env.MANO_DATABASE_URL ?? 'mano.db').replace(/^sqlite:/, '')
    const database = new DatabaseSync(path)
    // Write-ahead logging: readers don't wait for writers
    database.exec('PRAGMA journal_mode = WAL')
    // SQLite ignores REFERENCES ... ON DELETE CASCADE unless this is on
    database.exec('PRAGMA foreign_keys = ON')
    migrate(database)
    opened = database
  }
  return opened
}

/** Runs `work` in a transaction: either all of its writes are stored, or none are. */
export function transaction<T>(work: () => T): T {
  const database = db()
  database.exec('BEGIN')
  try {
    const result = work()
    database.exec('COMMIT')
    return result
  } catch (error) {
    database.exec('ROLLBACK')
    throw error
  }
}

/**
 * Runs the SQL files in migrations/ that haven't run yet, in order, each in a transaction.
 * They're named `NNNN_description.sql`; the number is the version recorded in `migrations`.
 */
function migrate(database: DatabaseSync) {
  database.exec(`CREATE TABLE IF NOT EXISTS migrations (
    version    INTEGER PRIMARY KEY NOT NULL,
    name       TEXT NOT NULL,
    applied_at INTEGER NOT NULL
  ) STRICT`)
  adoptSqlxMigrations(database)

  const applied = new Set(
    database
      .prepare('SELECT version FROM migrations')
      .all()
      .map((row) => row.version),
  )

  const files = readdirSync(MIGRATIONS_DIR)
    .filter((file) => /^\d+_.+\.sql$/.test(file))
    .sort()

  for (const file of files) {
    const version = Number.parseInt(file, 10)
    if (applied.has(version)) continue

    const sql = readFileSync(new URL(file, MIGRATIONS_DIR), 'utf8')
    database.exec('BEGIN')
    try {
      database.exec(sql)
      database
        .prepare('INSERT INTO migrations (version, name, applied_at) VALUES (?, ?, ?)')
        .run(version, file, now())
      database.exec('COMMIT')
    } catch (error) {
      database.exec('ROLLBACK')
      throw new Error(`migration ${file} failed`, { cause: error })
    }
  }
}

/**
 * A database made by the earlier Rust server records its migrations in sqlx's
 * `_sqlx_migrations` table. Copy those over once, so they don't run a second time.
 */
function adoptSqlxMigrations(database: DatabaseSync) {
  const hasSqlxTable = database
    .prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = '_sqlx_migrations'")
    .get()
  if (!hasSqlxTable) return

  database.exec(`INSERT OR IGNORE INTO migrations (version, name, applied_at)
    SELECT version, description, unixepoch(installed_on) FROM _sqlx_migrations WHERE success = 1`)
}
