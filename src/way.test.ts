import assert from 'node:assert/strict'
import { test } from 'node:test'
import { learn } from './cities/index.ts'
import { dayName, someday } from './dates.ts'
import type { Part, Trip, Way } from './trips.ts'
import { describeJourney, journeyTo, kmBetween, limitsOf, notesFor } from './way.ts'

learn('t1', { name: 'Trieste', country: 'Italy', at: [45.65, 13.777], zone: 'Europe/Rome' })
learn('t2', { name: 'New York City', country: 'United States', at: [40.714, -74.006], zone: 'America/New_York' })
learn('t3', { name: 'Tokyo', country: 'Japan', at: [35.69, 139.69], zone: 'Asia/Tokyo' })

const part = (id: string, city: string, start: string, end: string, more: Partial<Part> = {}): Part => ({ id, city, dates: { start: `2027-05-${start}`, end: `2027-05-${end}` }, kept: [], plan: null, progress: null, dismissed: [], ...more })
const trip = (...parts: Part[]): Trip => ({ id: 'x', parts, updated: 1 })
const to = (way: Partial<Way> | undefined, city = 't1', start = '16', from = 'ljubljana') =>
  trip(part('a', from, '14', '16', { arrive: 600, depart: 1 }), part('b', city, start, '18', { arrive: 2, depart: 1080, ...(way && { way: { from: 'a', by: 'train', ...way } }) }))
const limits = (trip: Trip) => trip.parts.map((part) => limitsOf(trip, part))

test('a train leaves time on both sides of it', () => {
  const there = to({ leaves: 850, arrives: 965 })
  // The times in the first and last city are only for coming from home and going back
  assert.deepEqual(limits(there), [[{ start: 600 }, {}, { end: 820 }], [{ start: 980 }, {}, { end: 1080 }]])
  assert.equal(describeJourney(journeyTo(there, 1)!), 'Train to Trieste, 14:10')
  const [a, b] = there.parts
  assert.deepEqual(notesFor(there, a, '2027-05-16').map(({ text }) => text), ['Your train to Trieste leaves at 14:10, so go to the station at 13:40.'])
  assert.deepEqual(notesFor(there, b, '2027-05-16').map(({ text }) => text), ['You arrive from Ljubljana at 16:05.'])
})

test('without times, a day in two cities is split, and separate days stay whole', () => {
  const [[, , { end }], [{ start }]] = limits(to(undefined))
  assert.ok(end! >= 780 && end! < start! && start! < 1020)
  assert.deepEqual(limits(to(undefined, 't1', '17')), [[{ start: 600 }, {}, {}], [{}, { end: 1080 }]])
  // A way from a city that was taken out since doesn't count
  assert.equal(journeyTo(to({ from: 'gone', leaves: 850 }), 1)!.way, undefined)
})

test('night trains arrive the next day, and flights cross time zones', () => {
  // Leaves on the 16th at 22:00 and arrives on the 17th at 7:00
  assert.deepEqual(limits(to({ leaves: 1320, arrives: 420, early: true }, 't1', '17')), [[{ start: 600 }, {}, { end: 1290 }], [{ start: 435 }, { end: 1080 }]])
  assert.deepEqual(limits(to({ leaves: 1320, arrives: 420 }))[1], [{ away: true }, { start: 435 }, { end: 1080 }])
  // Tokyo at 17:00 is New York at 16:45 on the same day
  const back = journeyTo(to({ by: 'flight', leaves: 1020, arrives: 1005 }, 't2', '16', 't3'), 1)!
  assert.deepEqual([back.leave, back.arrive], [{ date: '2027-05-16', minutes: 1020 }, { date: '2027-05-16', minutes: 1005 }])
  assert.ok(Math.abs(kmBetween([35.69, 139.69], [40.714, -74.006]) - 10_850) < 50)
})

test('days without dates count on from city to city', () => {
  const { start } = someday(1)
  assert.equal(dayName({ start, end: start }, 2), 'Day 3')
  assert.equal(dayName({ start: '2100-01-04', end: '2100-01-05' }, 0), 'Day 4')
})
