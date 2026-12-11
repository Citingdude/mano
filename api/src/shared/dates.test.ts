import assert from 'node:assert/strict'
import { test } from 'node:test'

import { DateSchema, TimeSchema, isValidDate, isValidTime } from './dates.ts'

test('accepts valid dates', () => {
  assert.ok(isValidDate('2026-12-08'))
  assert.ok(isValidDate('2026-01-31'))
  assert.ok(isValidDate('2028-02-29')) // leap year
  assert.ok(isValidDate('2000-02-29')) // divisible by 400: leap year
})

test('rejects invalid dates', () => {
  assert.ok(!isValidDate('2026-02-29')) // not a leap year
  assert.ok(!isValidDate('1900-02-29')) // divisible by 100: not a leap year
  assert.ok(!isValidDate('2026-04-31'))
  assert.ok(!isValidDate('2026-13-01'))
  assert.ok(!isValidDate('2026-00-10'))
  assert.ok(!isValidDate('2026-12-00'))
  assert.ok(!isValidDate('2026-1-08'))
  assert.ok(!isValidDate('2026-12-08T10:00'))
  assert.ok(!isValidDate('+026-12-08'))
  assert.ok(!isValidDate(''))
})

test('accepts valid times', () => {
  assert.ok(isValidTime('00:00'))
  assert.ok(isValidTime('09:05'))
  assert.ok(isValidTime('23:59'))
})

test('rejects invalid times', () => {
  assert.ok(!isValidTime('24:00'))
  assert.ok(!isValidTime('12:60'))
  assert.ok(!isValidTime('9:05'))
  assert.ok(!isValidTime('09:05:00'))
  assert.ok(!isValidTime('0905'))
  assert.ok(!isValidTime('+9:05'))
  assert.ok(!isValidTime(''))
})

test('the schemas check the value', () => {
  assert.ok(DateSchema.safeParse('2026-12-08').success)
  assert.ok(!DateSchema.safeParse('2026-02-30').success)
  assert.ok(!TimeSchema.safeParse('25:00').success)
})
