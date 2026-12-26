/**
 * The API end to end: real routes and SQL, on a throwaway in-memory database.
 */
import assert from 'node:assert/strict'
import { before, describe, test } from 'node:test'

// Before anything opens the database
process.env.MANO_DATABASE_URL = ':memory:'
process.env.NODE_ENV = 'development'

const { app } = await import('./app.ts')
const { addUser, hashPassword, setUserPerson } = await import('./users/users.ts')
const { addPerson } = await import('./people/people.ts')

let cookie = ''

/** A request to the app, carrying the session cookie once logged in */
function request(method: string, path: string, body?: unknown) {
  return app.request(path, {
    method,
    headers: {
      ...(cookie && { cookie }),
      ...(body !== undefined && { 'content-type': 'application/json' }),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  })
}

before(async () => {
  // Two logins, three people: glenn is linked to his person, the child has no login, and
  // the partner's login isn't anyone in the calendar
  addPerson('glenn', 'Glenn', '#3b82f6')
  addPerson('lieselotte', 'Lieselotte', '#ec4899')
  addPerson('kid', 'Kid', '#10b981')
  addUser('glenn', 'Glenn', await hashPassword('correct horse'))
  setUserPerson('glenn', 'glenn')
  addUser('partner', 'Partner', await hashPassword('battery staple'))
})

describe('auth', () => {
  test('health needs no login', async () => {
    const res = await request('GET', '/api/health')
    assert.equal(res.status, 200)
    assert.equal((await res.json()).status, 'ok')
  })

  test('calendar needs a login', async () => {
    const res = await request('GET', '/api/calendar')
    assert.equal(res.status, 401)
    assert.deepEqual(await res.json(), { message: 'Not logged in' })
  })

  test('a wrong password is refused', async () => {
    const res = await request('POST', '/api/auth/login', { username: 'glenn', password: 'nope' })
    assert.equal(res.status, 401)
    assert.deepEqual(await res.json(), { message: 'Wrong username or password' })
  })

  test('logging in sets the session cookie', async () => {
    const res = await request('POST', '/api/auth/login', {
      username: ' Glenn ',
      password: 'correct horse',
    })
    assert.equal(res.status, 200)
    assert.deepEqual(await res.json(), { id: 'glenn', name: 'Glenn', personId: 'glenn' })

    const setCookie = res.headers.get('set-cookie') ?? ''
    assert.match(setCookie, /^mano_session=[0-9a-f]{64};/)
    assert.match(setCookie, /HttpOnly/)
    assert.match(setCookie, /SameSite=Lax/)
    cookie = setCookie.split(';')[0]!
  })

  test('me returns the user and renews the cookie', async () => {
    const res = await request('GET', '/api/auth/me')
    assert.equal(res.status, 200)
    assert.deepEqual(await res.json(), { id: 'glenn', name: 'Glenn', personId: 'glenn' })
    assert.match(res.headers.get('set-cookie') ?? '', /Max-Age=7776000/)
  })

  test('a user without a person has no personId', async () => {
    const res = await request('POST', '/api/auth/login', {
      username: 'partner',
      password: 'battery staple',
    })
    assert.deepEqual(await res.json(), { id: 'partner', name: 'Partner' })
  })
})

describe('people', () => {
  test('lists everyone plans can be for, in order', async () => {
    const res = await request('GET', '/api/people')
    assert.equal(res.status, 200)
    assert.deepEqual(await res.json(), [
      { id: 'glenn', name: 'Glenn', color: '#3b82f6' },
      { id: 'lieselotte', name: 'Lieselotte', color: '#ec4899' },
      { id: 'kid', name: 'Kid', color: '#10b981' },
    ])
  })

  test('need a login', async () => {
    const res = await app.request('/api/people')
    assert.equal(res.status, 401)
  })
})

describe('calendar', () => {
  test('sets and clears shifts', async () => {
    let res = await request('PUT', '/api/shifts/2026-12-24', { shiftTypeId: 'vroege' })
    assert.equal(res.status, 200)
    assert.deepEqual(await res.json(), { date: '2026-12-24', shiftTypeId: 'vroege' })

    res = await request('PUT', '/api/shifts/2026-02-30', { shiftTypeId: 'vroege' })
    assert.equal(res.status, 400)
    assert.match((await res.json()).message, /not a valid date/)

    res = await request('PUT', '/api/shifts/2026-12-25', { shiftTypeId: 'Vroege!' })
    assert.equal(res.status, 400)

    res = await request('DELETE', '/api/shifts/2026-12-24')
    assert.equal(res.status, 204)
    res = await request('DELETE', '/api/shifts/2026-12-24') // safe to repeat
    assert.equal(res.status, 204)
  })

  test('saves events, trimmed, and leaves out empty fields', async () => {
    let res = await request('PUT', '/api/events/ev1', { date: '2026-12-24', title: '  Kerst  ' })
    assert.equal(res.status, 200)
    assert.deepEqual(await res.json(), { id: 'ev1', date: '2026-12-24', title: 'Kerst' })

    res = await request('PUT', '/api/events/ev2', {
      date: '2026-12-24',
      title: 'Etentje',
      time: '18:30',
      personId: 'lieselotte',
    })
    assert.equal(res.status, 200)

    // A person without a login
    res = await request('PUT', '/api/events/ev7', {
      date: '2026-12-25',
      title: 'Zwemles',
      personId: 'kid',
    })
    assert.equal(res.status, 200)

    // A login that isn't a person
    res = await request('PUT', '/api/events/ev8', {
      date: '2026-12-25',
      title: 'x',
      personId: 'partner',
    })
    assert.equal(res.status, 400)
    assert.deepEqual(await res.json(), { message: 'there is no person partner' })

    res = await request('PUT', '/api/events/ev3', {
      date: '2026-12-24',
      title: 'x',
      personId: 'nobody',
    })
    assert.equal(res.status, 400)
    assert.deepEqual(await res.json(), { message: 'there is no person nobody' })

    res = await request('PUT', '/api/events/ev4', { date: '2026-12-24', title: '   ' })
    assert.equal(res.status, 400)

    res = await request('PUT', '/api/events/bad id', { date: '2026-12-24', title: 'x' })
    assert.equal(res.status, 400)
  })

  test('imports all or nothing', async () => {
    const valid = {
      version: 1,
      shiftTypes: [{ id: 'ignored' }],
      shifts: { '2026-12-01': 'late', '2026-12-02': 'nacht' },
      events: [{ id: 'ev5', date: '2026-12-01', title: 'Feestje', time: '20:00' }],
    }

    let res = await request('POST', '/api/import', {
      ...valid,
      events: [...valid.events, { id: 'ev6', date: '2026-12-01', title: '' }],
    })
    assert.equal(res.status, 400)

    res = await request('POST', '/api/import', { ...valid, version: 2 })
    assert.deepEqual(await res.json(), { message: 'unknown export version 2' })

    res = await request('POST', '/api/import', valid)
    assert.equal(res.status, 200)
    assert.deepEqual(await res.json(), { shifts: 2, events: 1, tasks: 0 })
  })

  test('returns the calendar, sorted and limited to a range', async () => {
    let res = await request('GET', '/api/calendar')
    assert.equal(res.status, 200)
    const all = await res.json()
    assert.deepEqual(all.shifts, { '2026-12-01': 'late', '2026-12-02': 'nacht' })
    // Untimed first on the same day; nothing from the failed import
    assert.deepEqual(
      all.events.map((event: { id: string }) => event.id),
      ['ev5', 'ev1', 'ev2', 'ev7'],
    )

    res = await request('GET', '/api/calendar?from=2026-12-02&to=2026-12-24')
    const range = await res.json()
    assert.deepEqual(range.shifts, { '2026-12-02': 'nacht' })
    assert.deepEqual(
      range.events.map((event: { id: string }) => event.id),
      ['ev1', 'ev2'],
    )

    res = await request('GET', '/api/calendar?from=yesterday')
    assert.equal(res.status, 400)
  })

  test('keeps the days and repetition of a plan', async () => {
    const put = (id: string, body: object) => request('PUT', `/api/events/${id}`, body)
    const ids = async (query: string) =>
      (await (await request('GET', `/api/calendar?${query}`)).json()).events.map(
        (event: { id: string }) => event.id,
      )

    const trip = { date: '2027-03-01', endDate: '2027-03-05', title: 'Reis' }
    assert.deepEqual(await (await put('trip', trip)).json(), { id: 'trip', ...trip })

    const course = {
      date: '2027-04-06',
      endDate: '2027-04-07',
      title: 'Les',
      repeat: 'weekly',
      repeatUntil: '2027-04-20',
      skippedDates: ['2027-04-13'],
    }
    assert.equal((await put('course', course)).status, 200)
    const birthday = { date: '2027-05-03', title: 'Jarig', repeat: 'yearly' }
    assert.equal((await put('birthday', birthday)).status, 200)

    const all = await (await request('GET', '/api/calendar?from=2027-01-01')).json()
    assert.deepEqual(all.events, [
      { id: 'trip', ...trip },
      { id: 'course', ...course },
      { id: 'birthday', ...birthday },
    ])

    // In range from the first day to the last, also when it started before the range
    assert.deepEqual(await ids('from=2027-03-05&to=2027-03-31'), ['trip'])
    assert.deepEqual(await ids('from=2027-03-06&to=2027-03-31'), [])
    assert.deepEqual(await ids('from=2027-04-21&to=2027-04-30'), ['course'])
    assert.deepEqual(await ids('from=2027-04-22&to=2027-04-30'), [])
    assert.deepEqual(await ids('from=2040-01-01'), ['birthday'])

    // What says nothing is left out, also when it was there before
    const once = { date: '2027-04-06', title: 'Les' }
    const res = await put('course', {
      ...once,
      endDate: once.date,
      repeatUntil: '2027-05-01',
      skippedDates: ['2027-04-13'],
    })
    assert.deepEqual(await res.json(), { id: 'course', ...once })
    assert.deepEqual(await ids('from=2027-04-07&to=2027-04-30'), [])

    for (const [body, message] of [
      [{ ...trip, endDate: '2027-02-28' }, 'the end date is before the date'],
      [{ ...trip, endDate: '2027-03-08', repeat: 'weekly' }, 'too long to repeat weekly'],
      [
        { ...birthday, repeatUntil: '2027-05-02' },
        'the repetition ends before the date',
      ],
    ] as const) {
      const refused = await put('bad', body)
      assert.equal(refused.status, 400)
      assert.deepEqual(await refused.json(), { message })
    }
    assert.equal((await put('bad', { ...trip, repeat: 'hourly' })).status, 400)

    for (const id of ['trip', 'course', 'birthday']) await request('DELETE', `/api/events/${id}`)
  })

  test('removes events', async () => {
    assert.equal((await request('DELETE', '/api/events/ev1')).status, 204)
    assert.equal((await request('DELETE', '/api/events/ev1')).status, 204)
  })
})

describe('changing the password', () => {
  /** Logs in as glenn without touching `cookie`: another device */
  async function otherDevice(password: string) {
    const res = await app.request('/api/auth/login', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ username: 'glenn', password }),
    })
    return { status: res.status, cookie: (res.headers.get('set-cookie') ?? '').split(';')[0]! }
  }

  test('needs the current password', async () => {
    const res = await request('PUT', '/api/auth/password', {
      currentPassword: 'nope',
      newPassword: 'new password',
    })
    assert.equal(res.status, 403)
    assert.deepEqual(await res.json(), { message: 'Wrong current password' })
  })

  test('refuses a short new password', async () => {
    const res = await request('PUT', '/api/auth/password', {
      currentPassword: 'correct horse',
      newPassword: 'short',
    })
    assert.equal(res.status, 400)
    assert.deepEqual(await res.json(), { message: 'use at least 8 characters' })
  })

  test('logs out other devices, not this one', async () => {
    const other = await otherDevice('correct horse')
    assert.equal(other.status, 200)

    const res = await request('PUT', '/api/auth/password', {
      currentPassword: 'correct horse',
      newPassword: 'new password',
    })
    assert.equal(res.status, 204)

    assert.equal((await request('GET', '/api/auth/me')).status, 200)
    const otherMe = await app.request('/api/auth/me', { headers: { cookie: other.cookie } })
    assert.equal(otherMe.status, 401)

    assert.equal((await otherDevice('correct horse')).status, 401)
    assert.equal((await otherDevice('new password')).status, 200)
  })
})

describe('logging out', () => {
  test('ends the session', async () => {
    const res = await request('POST', '/api/auth/logout')
    assert.equal(res.status, 204)
    assert.match(res.headers.get('set-cookie') ?? '', /mano_session=;.*Max-Age=0/)

    assert.equal((await request('GET', '/api/auth/me')).status, 401)
  })
})

describe('docs', () => {
  test('serves the spec and the docs page', async () => {
    const spec = await (await request('GET', '/api/openapi.json')).json()
    assert.equal(spec.info.title, 'Mano API')
    assert.equal((await request('GET', '/api/docs')).status, 200)
  })
})
