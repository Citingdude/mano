/**
 * Sends the reminders of tasks when their time comes, as notifications to the devices of
 * whoever the task is for.
 */
import { listPeople } from '../people/people.ts'
import { type Device, type Notification, type SendResult, sendPush } from '../push/send.ts'
import { devicesFor, removeDevice } from '../push/store.ts'
import { now } from '../shared/clock.ts'
import { type DueTask, dueTasks, markReminded } from './store.ts'

const CHECK_MS = 15_000

/** Too late to still be useful (the server was down, or no push service could be reached) */
const GIVE_UP_SECONDS = 24 * 60 * 60

type Send = (device: Device, notification: Notification) => Promise<SendResult>

/**
 * Sends every reminder that's due. One that reached no device because of a passing problem
 * (no network) stays due, so the next check tries again.
 */
export async function sendDueReminders(send: Send = sendPush): Promise<void> {
  const time = now()
  for (const task of dueTasks(time)) {
    if (task.doneAt === undefined && time - task.remindAt < GIVE_UP_SECONDS) {
      const results = await notify(task, send)
      if (results.includes('failed') && !results.includes('sent')) continue
    }
    markReminded(task)
  }
}

async function notify(task: DueTask, send: Send): Promise<SendResult[]> {
  const person = listPeople().find((p) => p.id === task.personId)
  const notification = {
    title: task.title,
    body: person ? `Herinnering voor ${person.name}` : 'Herinnering voor jullie samen',
    url: '/taken',
    tag: `task-${task.id}`,
  }
  return Promise.all(
    devicesFor(task.personId).map(async (device) => {
      const result = await send(device, notification)
      if (result === 'gone') removeDevice(device.endpoint)
      return result
    }),
  )
}

/** Checks for due reminders for as long as the server runs, one check at a time */
export function startReminders() {
  let running = false
  const check = async () => {
    if (running) return
    running = true
    try {
      await sendDueReminders()
    } catch (error) {
      console.error('sending reminders failed', error)
    } finally {
      running = false
    }
  }
  void check()
  setInterval(check, CHECK_MS)
}
