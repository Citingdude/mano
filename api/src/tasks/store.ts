/** The `tasks` table. The only place that writes SQL for it. */
import { now } from '../shared/clock.ts'
import { db } from '../shared/db.ts'
import type { Task } from './model.ts'

type TaskRow = {
  id: string
  title: string
  date: string | null
  person_id: string | null
  remind_at: number | null
  done_at: number | null
}

/** NULL columns become missing fields, matching the optional ones in the API */
function toTask(row: TaskRow): Task {
  return {
    id: row.id,
    title: row.title,
    ...(row.date !== null && { date: row.date }),
    ...(row.person_id !== null && { personId: row.person_id }),
    ...(row.remind_at !== null && { remindAt: row.remind_at }),
    ...(row.done_at !== null && { doneAt: row.done_at }),
  }
}

const COLUMNS = 'id, title, date, person_id, remind_at, done_at'

/** All tasks, also the ones that are done, oldest first */
export function listTasks(): Task[] {
  const rows = db().prepare(`SELECT ${COLUMNS} FROM tasks ORDER BY created_at, id`).all()
  return (rows as TaskRow[]).map(toTask)
}

/**
 * Creates the task, or replaces it when the id exists.
 *
 * A reminder that has already passed when it arrives counts as dealt with. Otherwise
 * undoing a removal, or importing an old export, would send it (again). Saving a task
 * without changing its reminder leaves alone whether that was sent.
 */
export function saveTask(task: Task, userId: string) {
  const time = now()
  const remindAt = task.remindAt ?? null
  const remindedAt = remindAt !== null && remindAt <= time ? time : null
  db()
    .prepare(
      `INSERT INTO tasks (id, title, date, person_id, remind_at, reminded_at, done_at,
                          created_at, created_by, updated_at, updated_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT (id) DO UPDATE SET
           title = excluded.title,
           date = excluded.date,
           person_id = excluded.person_id,
           reminded_at = CASE WHEN tasks.remind_at IS excluded.remind_at
                              THEN tasks.reminded_at ELSE excluded.reminded_at END,
           remind_at = excluded.remind_at,
           done_at = excluded.done_at,
           updated_at = excluded.updated_at,
           updated_by = excluded.updated_by`,
    )
    .run(
      task.id,
      task.title,
      task.date ?? null,
      task.personId ?? null,
      remindAt,
      remindedAt,
      task.doneAt ?? null,
      time,
      userId,
      time,
      userId,
    )
}

/** Removes a task; does nothing when it doesn't exist */
export function deleteTask(id: string) {
  db().prepare('DELETE FROM tasks WHERE id = ?').run(id)
}

// ---- Reminders ----

export type DueTask = Task & { remindAt: number }

/** The tasks whose reminder is due and not dealt with yet, also those already done */
export function dueTasks(time: number): DueTask[] {
  const rows = db()
    .prepare(
      `SELECT ${COLUMNS} FROM tasks
       WHERE remind_at IS NOT NULL AND reminded_at IS NULL AND remind_at <= ?
       ORDER BY remind_at`,
    )
    .all(time)
  return (rows as TaskRow[]).map(toTask) as DueTask[]
}

/** Marks a reminder as dealt with, unless it was moved to another time meanwhile */
export function markReminded(task: DueTask) {
  db()
    .prepare('UPDATE tasks SET reminded_at = ? WHERE id = ? AND remind_at = ?')
    .run(now(), task.id, task.remindAt)
}
