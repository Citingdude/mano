import { defineStore } from 'pinia'
import { ref, watch } from 'vue'
import { api } from '@/api/client'
import { newId } from '@/lib/date'
import { arrayOf, read } from '@/lib/storage'
import type { Change } from '@/lib/sync'
import type { Task, TaskFields } from '@/lib/types'
import { useSyncStore } from './sync'

/** The tasks as last loaded (plus local changes), so the app opens offline */
const TASKS_KEY = 'mano:tasks'

export const useTasksStore = defineStore('tasks', () => {
  const sync = useSyncStore()
  /** All tasks, also the ones that are done */
  const tasks = ref<Task[]>(read(TASKS_KEY, (d) => arrayOf<Task>(d)) ?? [])
  watch(tasks, () => localStorage.setItem(TASKS_KEY, JSON.stringify(tasks.value)), { deep: true })

  function upsert(task: Task) {
    const i = tasks.value.findIndex((t) => t.id === task.id)
    if (i < 0) tasks.value.push(task)
    else tasks.value[i] = task
  }

  function apply(change: Change) {
    if (change.kind === 'task') upsert(change.task)
    else if (change.kind === 'removeTask')
      tasks.value = tasks.value.filter((t) => t.id !== change.id)
    else if (change.kind === 'import') change.data.tasks?.forEach(upsert)
  }

  sync.register({
    apply,
    async load() {
      const { data, response } = await api.GET('/api/tasks')
      return { response, show: data && (() => (tasks.value = data)) }
    },
    reset: () => (tasks.value = []),
  })

  const taskById = (id: string) => tasks.value.find((t) => t.id === id)

  /** Trims the title and drops empty optional fields; null when the title is empty. */
  function clean({ title, date, personId, remindAt }: TaskFields): Omit<Task, 'id'> | null {
    const trimmed = title.trim()
    if (!trimmed) return null
    return {
      title: trimmed,
      ...(date ? { date } : {}),
      ...(personId ? { personId } : {}),
      ...(remindAt !== undefined ? { remindAt } : {}),
    }
  }

  function addTask(fields: TaskFields) {
    const f = clean(fields)
    if (f) sync.commit({ kind: 'task', task: { id: newId(), ...f } })
  }

  /** Replaces what the user fills in */
  function updateTask(id: string, fields: TaskFields) {
    const f = clean(fields)
    const existing = taskById(id)
    if (!f || !existing) return
    const { doneAt } = existing
    sync.commit({ kind: 'task', task: { id, ...f, ...(doneAt !== undefined ? { doneAt } : {}) } })
  }

  function setDone(id: string, done: boolean) {
    const existing = taskById(id)
    if (!existing) return
    const task = { ...existing }
    if (done) task.doneAt = Math.floor(Date.now() / 1000)
    else delete task.doneAt
    sync.commit({ kind: 'task', task })
  }

  function removeTask(id: string) {
    sync.commit({ kind: 'removeTask', id })
  }

  /** Puts a removed task back (undo) */
  function restoreTask(task: Task) {
    if (!taskById(task.id)) sync.commit({ kind: 'task', task })
  }

  return { tasks, addTask, updateTask, setDone, removeTask, restoreTask }
})
