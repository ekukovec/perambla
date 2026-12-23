import assert from 'node:assert/strict'
import { test } from 'node:test'
import { countDays, dayName, daysFrom, formatDays, formatRange, gapBetween, hasDates, isAmerican, isDates, lengthInWords, someday, weekday, weekdayIndex } from './dates.ts'

const trip = { start: '2027-05-14', end: '2027-05-16' }

test('trip dates', () => {
  assert.equal(countDays(trip), 3)
  assert.equal(lengthInWords(trip), 'Three days')
  assert.equal(weekday(trip.start), 'Friday')
  assert.deepEqual(['2027-05-17', '2027-05-23'].map(weekdayIndex), [0, 6])
  assert.match(formatRange(trip), /^14 to 16 May( 2027)?$/)
  assert.equal(dayName(trip, 2), 'Sunday 16')
  // Across a month end and the clock change on 28 March 2027
  assert.deepEqual(daysFrom('2027-03-27', 3), { start: '2027-03-27', end: '2027-03-29' })
  assert.deepEqual(daysFrom('2027-04-30', 3), { start: '2027-04-30', end: '2027-05-02' })
})

test('rejects broken saved dates', () => {
  assert.ok(isDates(trip))
  for (const bad of [null, {}, { start: 'x', end: 'y' }, { start: trip.end, end: trip.start }, { start: '2027-05-01', end: '2027-07-30' }])
    assert.ok(!isDates(bad))
})

test('a trip can wait for its dates', () => {
  assert.ok(isDates(someday(3)) && !hasDates(someday(3)) && hasDates(trip))
  assert.equal(formatRange(someday(3)), '3 days, no dates yet')
  assert.equal(dayName(someday(3), 1), 'Day 2')
})

test('dates are American only in America', () => {
  assert.ok(isAmerican('en-US', 'America/New_York'))
  assert.ok(!isAmerican('en-US', 'Europe/Ljubljana') && !isAmerican('en-GB', 'America/New_York') && !isAmerican('es-MX', 'America/Mexico_City'))
})

test('days between two cities that neither covers', () => {
  const piran = { start: '2027-01-10', end: '2027-01-14' }
  const gap = gapBetween(piran, { start: '2027-01-17', end: '2027-01-19' })
  assert.deepEqual(gap, { start: '2027-01-15', end: '2027-01-16' })
  assert.match(formatDays(gap!), /^15 and 16 January( 2027)?$/)
  assert.match(formatDays(gapBetween(piran, { start: '2027-01-16', end: '2027-01-19' })!), /^15 January( 2027)?$/)
  // The last day in one city can be the first in the next, and the next day is no gap either
  assert.equal(gapBetween(piran, { start: '2027-01-14', end: '2027-01-19' }), undefined)
  assert.equal(gapBetween(piran, { start: '2027-01-15', end: '2027-01-19' }), undefined)
})
