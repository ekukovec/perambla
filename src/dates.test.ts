import assert from 'node:assert/strict'
import { test } from 'node:test'
import { countDays, formatRange, isDates, lengthInWords, moveStart, weekday, weekdayIndex } from './dates.ts'

const trip = { start: '2027-05-14', end: '2027-05-16' }

test('trip dates', () => {
  assert.equal(countDays(trip), 3)
  assert.equal(lengthInWords(trip), 'Three days')
  assert.equal(weekday(trip.start), 'Friday')
  assert.deepEqual(['2027-05-17', '2027-05-23'].map(weekdayIndex), [0, 6])
  assert.match(formatRange(trip), /^14\s?–\s?16 May$/)
  // Across a month end and the clock change on 28 March 2027
  assert.deepEqual(moveStart(trip, '2027-03-27'), { start: '2027-03-27', end: '2027-03-29' })
  assert.deepEqual(moveStart(trip, '2027-04-30'), { start: '2027-04-30', end: '2027-05-02' })
})

test('rejects broken saved dates', () => {
  assert.ok(isDates(trip))
  for (const bad of [null, {}, { start: 'x', end: 'y' }, { start: trip.end, end: trip.start }, { start: '2027-05-01', end: '2027-05-30' }])
    assert.ok(!isDates(bad))
})
