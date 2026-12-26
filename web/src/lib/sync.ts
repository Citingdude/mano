import { api } from '@/api/client'
import type { CalendarEvent, ShiftType, Task } from './types'

/** The shape of an export file, and of the calendar data before the backend */
export interface Persisted {
  version: 1
  shiftTypes: ShiftType[]
  shifts: Record<string, string>
  events: CalendarEvent[]
  /** Only in export files, and not in those from before there were tasks */
  tasks?: Task[]
}

/**
 * A change waiting to reach the server. Each one replaces a whole item (or deletes it),
 * so sending one twice does no harm, and only the latest change per item matters.
 */
export type Change =
  | { kind: 'shift'; date: string; typeId: string | null } // null clears the day
  | { kind: 'event'; event: CalendarEvent }
  | { kind: 'removeEvent'; id: string }
  | { kind: 'task'; task: Task }
  | { kind: 'removeTask'; id: string }
  /** `legacy`: the one-time upload of this device's data from before the backend */
  | { kind: 'import'; data: Persisted; legacy?: boolean }

export interface Queued {
  /** Changes with the same key replace each other: the item they change */
  key: string
  change: Change
}

export function keyFor(change: Change): string {
  switch (change.kind) {
    case 'shift':
      return `shift:${change.date}`
    case 'event':
      return `event:${change.event.id}`
    case 'removeEvent':
      return `event:${change.id}`
    case 'task':
      return `task:${change.task.id}`
    case 'removeTask':
      return `task:${change.id}`
    case 'import':
      // Never replaced: every import is sent
      return `import:${Date.now()}:${Math.random()}`
  }
}

/**
 * - ok: stored
 * - rejected: the server refused it (invalid); sending again won't help
 * - unauthorized: the session is gone
 * - retry: offline or a server error; try again later
 */
export type SendResult = 'ok' | 'rejected' | 'unauthorized' | 'retry'

function request(change: Change): Promise<{ response: Response }> {
  switch (change.kind) {
    case 'shift': {
      const params = { path: { date: change.date } }
      return change.typeId
        ? api.PUT('/api/shifts/{date}', { params, body: { shiftTypeId: change.typeId } })
        : api.DELETE('/api/shifts/{date}', { params })
    }
    case 'event': {
      const { id, ...fields } = change.event
      return api.PUT('/api/events/{id}', { params: { path: { id } }, body: fields })
    }
    case 'removeEvent':
      return api.DELETE('/api/events/{id}', { params: { path: { id: change.id } } })
    case 'task': {
      const { id, ...fields } = change.task
      return api.PUT('/api/tasks/{id}', { params: { path: { id } }, body: fields })
    }
    case 'removeTask':
      return api.DELETE('/api/tasks/{id}', { params: { path: { id: change.id } } })
    case 'import': {
      // The server keeps no shift types: those are defined in the app
      const { shifts, events, tasks } = change.data
      return api.POST('/api/import', { body: { version: 1, shifts, events, tasks } })
    }
  }
}

export async function send(change: Change): Promise<SendResult> {
  try {
    const { response } = await request(change)
    if (response.ok) return 'ok'
    if (response.status === 401) return 'unauthorized'
    return response.status < 500 ? 'rejected' : 'retry'
  } catch {
    return 'retry' // no connection
  }
}
