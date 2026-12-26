import assert from 'node:assert/strict'
import { test } from 'node:test'

import {
  dayLabel,
  doneTasks,
  fromLocalInput,
  groupTasks,
  reminderLabel,
  taskDay,
  toLocalInput,
} from '../tasks.ts'

const TODAY = '2026-12-26'
const at = (local: string) => fromLocalInput(local)!

test('groups open tasks by when they are due, soonest first', () => {
  const groups = groupTasks(
    [
      { id: 'none', title: '' },
      { id: 'later2', title: '', date: '2027-01-02' },
      { id: 'later1', title: '', date: '2026-12-27' },
      { id: 'today-first', title: '', date: TODAY },
      { id: 'today-second', title: '', date: TODAY },
      { id: 'today-18h', title: '', remindAt: at('2026-12-26T18:00') },
      { id: 'late', title: '', date: '2026-12-25' },
      { id: 'done', title: '', date: TODAY, doneAt: 1 },
    ],
    TODAY,
  )
  assert.deepEqual(
    groups.map((g) => [g.id, ...g.tasks.map((t) => t.id)]),
    [
      ['late', 'late'],
      ['today', 'today-18h', 'today-first', 'today-second'],
      ['later', 'later1', 'later2'],
      ['someday', 'none'],
    ],
  )
  assert.deepEqual(groupTasks([], TODAY), [])
})

test('the day to do it by goes before the day of the reminder', () => {
  const task = { id: 'a', title: '', date: '2026-12-31', remindAt: at('2026-12-30T09:05') }
  assert.equal(taskDay(task), '2026-12-31')
  assert.match(reminderLabel(task, TODAY)!, /30.* 09:05$/)
  assert.equal(reminderLabel({ ...task, date: '2026-12-30' }, TODAY), '09:05')
  assert.equal(reminderLabel({ id: 'b', title: '' }, TODAY), undefined)
})

test('names the days around today', () => {
  assert.equal(dayLabel('2026-12-25', TODAY), 'gisteren')
  assert.equal(dayLabel('2026-12-26', TODAY), 'vandaag')
  assert.equal(dayLabel('2026-12-27', TODAY), 'morgen')
  assert.equal(dayLabel('2027-01-01', '2026-12-31'), 'morgen')
  assert.match(dayLabel('2026-12-29', TODAY), /29/)
})

test('lists done tasks, the latest first', () => {
  const tasks = [
    { id: 'a', title: '', doneAt: 1 },
    { id: 'b', title: '' },
    { id: 'c', title: '', doneAt: 2 },
  ]
  assert.deepEqual(
    doneTasks(tasks).map((t) => t.id),
    ['c', 'a'],
  )
})

test('converts to and from a datetime-local input', () => {
  assert.equal(toLocalInput(at('2026-07-01T08:05')), '2026-07-01T08:05')
  assert.equal(fromLocalInput(''), undefined)
})
