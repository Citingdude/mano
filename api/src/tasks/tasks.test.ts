/** Tasks, notifications and reminders, on a throwaway in-memory database. */
import assert from 'node:assert/strict'
import { before, beforeEach, describe, test } from 'node:test'

// Before anything opens the database
process.env.MANO_DATABASE_URL = ':memory:'

const { app } = await import('../app.ts')
const { createSession, endOtherSessions } = await import('../auth/session.ts')
const { addPerson } = await import('../people/people.ts')
const { now } = await import('../shared/clock.ts')
const { db } = await import('../shared/db.ts')
const { addUser, setUserPerson } = await import('../users/users.ts')
const { sendDueReminders } = await import('./reminders.ts')
const { saveTask } = await import('./store.ts')

type Result = 'sent' | 'gone' | 'failed'

let glenn = ''
let lies = ''

function request(token: string, method: string, path: string, body?: unknown) {
  return app.request(path, {
    method,
    headers: { cookie: `mano_session=${token}`, 'content-type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  })
}

const subscription = (name: string) => ({
  endpoint: `https://push.example/${name}`,
  keys: { p256dh: 'B'.repeat(87), auth: 'a'.repeat(22) },
})

/** Runs the reminder check with a fake push service; gives back what it was asked to send */
async function check(result: Result = 'sent') {
  const sent: string[] = []
  await sendDueReminders(async (device, { title, body }) => {
    sent.push(`${new URL(device.endpoint).pathname.slice(1)}: ${title} (${body})`)
    return result
  })
  return sent.sort()
}

/** Moves a reminder into the past, as if its time had come */
function comeDue(id: string, secondsAgo = 5) {
  db()
    .prepare('UPDATE tasks SET remind_at = ? WHERE id = ?')
    .run(now() - secondsAgo, id)
}

before(() => {
  addPerson('glenn', 'Glenn', '#3b82f6')
  addPerson('lieselotte', 'Lieselotte', '#ec4899')
  addPerson('kid', 'Kid', '#10b981')
  addUser('glenn', 'Glenn', 'x')
  setUserPerson('glenn', 'glenn')
  addUser('lieselotte', 'Lieselotte', 'x')
  setUserPerson('lieselotte', 'lieselotte')
})

beforeEach(async () => {
  db().exec('DELETE FROM tasks; DELETE FROM sessions')
  glenn = createSession('glenn')
  lies = createSession('lieselotte')
  await request(glenn, 'PUT', '/api/push/subscription', subscription('glenn'))
  await request(lies, 'PUT', '/api/push/subscription', subscription('lies'))
})

describe('tasks', () => {
  test('need a login', async () => {
    assert.equal((await app.request('/api/tasks')).status, 401)
    assert.equal((await app.request('/api/push/key')).status, 401)
  })

  test('are saved, replaced and removed', async () => {
    let res = await request(glenn, 'PUT', '/api/tasks/t1', { title: '  Melk  ' })
    assert.equal(res.status, 200)
    assert.deepEqual(await res.json(), { id: 't1', title: 'Melk' })

    const full = { title: 'Brood', date: '2026-12-31', personId: 'kid', remindAt: 9, doneAt: 10 }
    await request(lies, 'PUT', '/api/tasks/t1', full)
    res = await request(glenn, 'GET', '/api/tasks')
    assert.deepEqual(await res.json(), [{ id: 't1', ...full }])

    assert.equal((await request(glenn, 'DELETE', '/api/tasks/t1')).status, 204)
    assert.equal((await request(glenn, 'DELETE', '/api/tasks/t1')).status, 204)
    assert.deepEqual(await (await request(glenn, 'GET', '/api/tasks')).json(), [])
  })

  test('refuses invalid ones', async () => {
    for (const body of [
      { title: ' ' },
      { title: 'x', date: '2026-02-30' },
      { title: 'x', personId: 'nobody' },
      { title: 'x', remindAt: 1.5 },
      { title: 'x', remindAt: -1 },
    ]) {
      const res = await request(glenn, 'PUT', '/api/tasks/t1', body)
      assert.equal(res.status, 400, JSON.stringify(body))
    }
    assert.equal((await request(glenn, 'PUT', '/api/tasks/bad id', { title: 'x' })).status, 400)
  })

  test('are part of an import', async () => {
    const file = { version: 1, shifts: {}, events: [], tasks: [{ id: 't1', title: 'Melk' }] }
    const res = await request(glenn, 'POST', '/api/import', file)
    assert.deepEqual(await res.json(), { shifts: 0, events: 0, tasks: 1 })
  })
})

describe('reminders', () => {
  const later = () => now() + 3600

  test('go out once, when their time comes', async () => {
    saveTask({ id: 't', title: 'Melk', remindAt: later() }, 'glenn')
    assert.deepEqual(await check(), [])
    comeDue('t')
    assert.deepEqual(await check(), [
      'glenn: Melk (Herinnering voor jullie samen)',
      'lies: Melk (Herinnering voor jullie samen)',
    ])
    assert.deepEqual(await check(), [])
  })

  test('go to whoever the task is for; for a child, to everyone', async () => {
    saveTask({ id: 'a', title: 'A', personId: 'lieselotte', remindAt: later() }, 'glenn')
    comeDue('a')
    assert.deepEqual(await check(), ['lies: A (Herinnering voor Lieselotte)'])

    saveTask({ id: 'b', title: 'B', personId: 'kid', remindAt: later() }, 'glenn')
    comeDue('b')
    assert.deepEqual(await check(), [
      'glenn: B (Herinnering voor Kid)',
      'lies: B (Herinnering voor Kid)',
    ])
  })

  test('are not sent for a finished task, also not when it is reopened later', async () => {
    saveTask({ id: 't', title: 'Melk', remindAt: later(), doneAt: 1 }, 'glenn')
    comeDue('t')
    assert.deepEqual(await check(), [])
    db().exec('UPDATE tasks SET done_at = NULL')
    assert.deepEqual(await check(), [])
  })

  test('that already passed are not sent (undo, import)', async () => {
    saveTask({ id: 't', title: 'Melk', remindAt: now() - 60 }, 'glenn')
    assert.deepEqual(await check(), [])
  })

  test('come again when moved, not when something else changes', async () => {
    saveTask({ id: 't', title: 'Melk', remindAt: later() }, 'glenn')
    comeDue('t')
    await check()
    const [task] = await (await request(glenn, 'GET', '/api/tasks')).json()
    saveTask({ ...task, title: 'Volle melk' }, 'glenn')
    assert.deepEqual(await check(), [])

    saveTask({ ...task, personId: 'glenn', remindAt: later() }, 'glenn')
    comeDue('t')
    assert.deepEqual(await check(), ['glenn: Melk (Herinnering voor Glenn)'])
  })

  test('are tried again after a failure, but not forever', async () => {
    saveTask({ id: 't', title: 'Melk', personId: 'glenn', remindAt: later() }, 'glenn')
    comeDue('t')
    assert.equal((await check('failed')).length, 1)
    assert.equal((await check('failed')).length, 1)
    comeDue('t', 25 * 3600)
    assert.deepEqual(await check(), [])
  })
})

describe('devices', () => {
  const remind = async (result?: Result) => {
    saveTask({ id: 't', title: 'T', remindAt: now() + 3600 }, 'glenn')
    comeDue('t')
    const sent = await check(result)
    db().exec('DELETE FROM tasks')
    return sent.map((line) => line.split(':')[0])
  }

  test('stop getting notifications when turned off, gone or logged out', async () => {
    assert.deepEqual(await remind(), ['glenn', 'lies'])

    await request(glenn, 'DELETE', '/api/push/subscription')
    assert.deepEqual(await remind(), ['lies'])

    const other = createSession('lieselotte')
    await request(other, 'PUT', '/api/push/subscription', subscription('tablet'))
    assert.deepEqual(await remind(), ['lies', 'tablet'])
    endOtherSessions('lieselotte', lies)
    assert.deepEqual(await remind(), ['lies'])

    await remind('gone')
    assert.deepEqual(await remind(), [])
  })

  test('are known once, also after logging in again', async () => {
    const again = createSession('lieselotte')
    await request(again, 'PUT', '/api/push/subscription', subscription('lies'))
    assert.deepEqual(await remind(), ['glenn', 'lies'])
  })

  test('need a usable subscription; the key stays the same', async () => {
    const bad = { ...subscription('x'), endpoint: 'http://push.example/x' }
    assert.equal((await request(glenn, 'PUT', '/api/push/subscription', bad)).status, 400)
    const badKeys = { ...subscription('x'), keys: { p256dh: 'x', auth: 'y' } }
    assert.equal((await request(glenn, 'PUT', '/api/push/subscription', badKeys)).status, 400)

    const key = async () => (await (await request(glenn, 'GET', '/api/push/key')).json()).publicKey
    assert.match(await key(), /^[A-Za-z0-9_-]{87}$/)
    assert.equal(await key(), await key())
  })
})
