/** How the task list is divided and worded. */
import { dateKey } from './date.ts'
import type { Task } from './types'

export interface TaskGroup {
  id: 'late' | 'today' | 'later' | 'someday'
  label: string
  tasks: Task[]
}

/** The day a task belongs to: the one to do it by, else that of its reminder */
export function taskDay(task: Task): string | undefined {
  if (task.date) return task.date
  return task.remindAt === undefined ? undefined : dateKey(new Date(task.remindAt * 1000))
}

/** The open tasks by when they're due, soonest first; groups without tasks are left out */
export function groupTasks(tasks: Task[], today: string): TaskGroup[] {
  const groups: TaskGroup[] = [
    { id: 'late', label: 'Te laat', tasks: [] },
    { id: 'today', label: 'Vandaag', tasks: [] },
    { id: 'later', label: 'Later', tasks: [] },
    { id: 'someday', label: 'Zonder datum', tasks: [] },
  ]
  const [late, today_, later, someday] = groups as [TaskGroup, TaskGroup, TaskGroup, TaskGroup]
  for (const task of tasks) {
    if (task.doneAt !== undefined) continue
    const day = taskDay(task)
    const group = !day ? someday : day < today ? late : day === today ? today_ : later
    group.tasks.push(task)
  }
  for (const group of groups) {
    group.tasks.sort(
      (a, b) =>
        (taskDay(a) ?? '').localeCompare(taskDay(b) ?? '') ||
        (a.remindAt ?? Infinity) - (b.remindAt ?? Infinity) ||
        0, // Infinity - Infinity is NaN: keep the order they were added in
    )
  }
  return groups.filter((group) => group.tasks.length)
}

/** The tasks that are done, the latest first */
export function doneTasks(tasks: Task[]): Task[] {
  return tasks.filter((t) => t.doneAt !== undefined).sort((a, b) => b.doneAt! - a.doneAt!)
}

const shortDay = new Intl.DateTimeFormat('nl-BE', {
  weekday: 'short',
  day: 'numeric',
  month: 'short',
})
const timeFormat = new Intl.DateTimeFormat('nl-BE', { hour: '2-digit', minute: '2-digit' })

/** "vandaag", "morgen", "gisteren", or "za 26 dec" */
export function dayLabel(day: string, today: string): string {
  if (day === today) return 'vandaag'
  const date = new Date(`${day}T12:00:00`)
  for (const [step, label] of [
    [1, 'gisteren'],
    [-1, 'morgen'],
  ] as const) {
    const near = new Date(date)
    near.setDate(near.getDate() + step)
    if (dateKey(near) === today) return label
  }
  return shortDay.format(date)
}

/** When the reminder comes: "18:30", with the day in front when that isn't the task's own */
export function reminderLabel(task: Task, today: string): string | undefined {
  if (task.remindAt === undefined) return undefined
  const at = new Date(task.remindAt * 1000)
  const time = timeFormat.format(at)
  const day = dateKey(at)
  return day === taskDay(task) ? time : `${dayLabel(day, today)} ${time}`
}

/** Unix seconds → the value of a datetime-local input, in this device's time zone */
export function toLocalInput(seconds: number): string {
  const d = new Date(seconds * 1000)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${dateKey(d)}T${pad(d.getHours())}:${pad(d.getMinutes())}`
}

/** The value of a datetime-local input → unix seconds; undefined when it's empty */
export function fromLocalInput(value: string): number | undefined {
  const ms = new Date(value).getTime()
  return Number.isNaN(ms) ? undefined : Math.floor(ms / 1000)
}
