import assert from 'node:assert/strict'
import { test } from 'node:test'

import { addDays, moveOccurrence, occurrenceOn, type PlanDays } from '../recurrence.ts'

/** The days from `from` to `to` that the plan is on */
function days(plan: PlanDays, from: string, to: string) {
  const found = []
  for (let day = from; day <= to; day = addDays(day, 1))
    if (occurrenceOn(plan, day)) found.push(day)
  return found
}

test('a plan on one day, and on several', () => {
  assert.deepEqual(days({ date: '2026-12-31' }, '2026-12-01', '2027-02-01'), ['2026-12-31'])
  const trip = { date: '2026-12-30', endDate: '2027-01-02' }
  assert.deepEqual(days(trip, '2026-12-01', '2027-02-01'), [
    '2026-12-30',
    '2026-12-31',
    '2027-01-01',
    '2027-01-02',
  ])
  assert.equal(occurrenceOn(trip, '2027-01-01'), '2026-12-30')
})

test('weekly and every two weeks, over a clock change', () => {
  const plan = { date: '2027-03-23', repeat: 'weekly' } as const
  assert.deepEqual(days(plan, '2027-03-01', '2027-04-07'), [
    '2027-03-23',
    '2027-03-30',
    '2027-04-06',
  ])
  assert.deepEqual(days({ ...plan, repeat: 'biweekly' }, '2027-03-01', '2027-04-20'), [
    '2027-03-23',
    '2027-04-06',
    '2027-04-20',
  ])
})

test('stops after the last day and leaves out skipped ones', () => {
  const plan: PlanDays = {
    date: '2027-01-08',
    endDate: '2027-01-10',
    repeat: 'weekly',
    repeatUntil: '2027-01-22',
    skippedDates: ['2027-01-15'],
  }
  // The last one starts on the last day, and still lasts three days
  assert.deepEqual(days(plan, '2027-01-01', '2027-03-01'), [
    '2027-01-08',
    '2027-01-09',
    '2027-01-10',
    '2027-01-22',
    '2027-01-23',
    '2027-01-24',
  ])
})

test('monthly on the 31st: the last day of shorter months', () => {
  assert.deepEqual(days({ date: '2027-01-31', repeat: 'monthly' }, '2027-01-01', '2027-05-01'), [
    '2027-01-31',
    '2027-02-28',
    '2027-03-31',
    '2027-04-30',
  ])
})

test('yearly, also from 29 February', () => {
  const plan = { date: '2024-02-29', repeat: 'yearly' } as const
  assert.deepEqual(days(plan, '2024-01-01', '2028-12-31'), [
    '2024-02-29',
    '2025-02-28',
    '2026-02-28',
    '2027-02-28',
    '2028-02-29',
  ])
})

test('the longest plans never overlap themselves', () => {
  const monthly = { date: '2027-01-31', endDate: '2027-02-27', repeat: 'monthly' } as const
  assert.equal(occurrenceOn(monthly, '2027-02-27'), '2027-01-31')
  assert.equal(occurrenceOn(monthly, '2027-02-28'), '2027-02-28')
  assert.equal(occurrenceOn(monthly, '2027-03-27'), '2027-02-28')
})

test('one time follows when the whole plan moves', () => {
  const weekly = { date: '2027-01-05', repeat: 'weekly' } as const
  const to = (date: string) => moveOccurrence(weekly, { ...weekly, date }, '2027-02-02')
  assert.equal(to('2027-01-07'), '2027-02-04')
  assert.equal(to('2027-01-04'), '2027-02-01')
  assert.equal(to('2027-01-12'), '2027-02-02')
  assert.equal(to('2027-03-02'), null)

  const monthly = { date: '2027-01-10', repeat: 'monthly' } as const
  assert.equal(
    moveOccurrence(monthly, { ...monthly, date: '2027-01-31' }, '2027-02-10'),
    '2027-02-28',
  )
  const yearly = { date: '2027-01-10', repeat: 'yearly' } as const
  assert.equal(
    moveOccurrence(yearly, { ...yearly, date: '2027-03-04' }, '2029-01-10'),
    '2029-03-04',
  )
  assert.equal(moveOccurrence(yearly, { ...yearly, repeat: 'weekly' }, '2029-01-10'), null)
})
