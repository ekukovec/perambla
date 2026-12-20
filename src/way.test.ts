import assert from 'node:assert/strict'
import { test } from 'node:test'
import { learn } from './cities/index.ts'
import { dayName, someday } from './dates.ts'
import type { Part, Trip, Way } from './trips.ts'
import { describeJourney, hop, journeyTo, kmBetween, limitsOf, lookUp, notesFor, usualWay, waysFor } from './way.ts'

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

test('a short hop is by bus, with the published minutes between the coast towns', () => {
  assert.equal(usualWay(7), 'bus')
  assert.equal(usualWay(82), 'train')
  assert.equal(usualWay(900), 'flight')
  assert.deepEqual([hop('piran', 'izola'), hop('izola', 'koper'), hop('koper', 'piran')].map(({ by, minutes }) => [by, minutes]), [['bus', 30], ['bus', 10], ['bus', 40]])
  assert.equal(hop('koper', 'ljubljana').by, 'train')
  // Without times, the day is split by the local bus: 30 minutes, and 10 before and 5 after it
  const coast = to(undefined, 'izola', '16', 'piran')
  const [[, , { end }], [{ start }]] = limits(coast)
  assert.equal(start! - end!, 45)
  // Walking, cycling and the boat
  const ways = ['walk', 'bike', 'boat'] as const
  const [walk, bike, boat] = ways.map((by) => to({ by, leaves: 600 }, 'izola', '16', 'piran'))
  assert.deepEqual(ways.map((_, i) => describeJourney(journeyTo([walk, bike, boat][i], 1)!)), ['Walk to Izola, 10:00', 'Cycle to Izola, 10:00', 'Boat to Izola, 10:00'])
  assert.deepEqual([walk, bike, boat].map((trip) => notesFor(trip, trip.parts[0], '2027-05-16')[0].text), [
    'You walk to Izola at 10:00.',
    'You cycle to Izola at 10:00.',
    'Your boat to Izola leaves at 10:00, so go to the pier at 9:45.',
  ])
  assert.deepEqual([walk, bike, boat].map((trip) => limits(trip)[1][0].start), [600 + 115, 600 + 35, 600 + 35 + 5])
  assert.match(lookUp('bike', { city: 'piran' }, { city: 'izola' }), /travelmode=bicycling/)
})

test('only the ways that make sense this far are offered, the usual one first', () => {
  assert.deepEqual(waysFor(7, 'bus'), ['bus', 'train', 'car', 'walk', 'bike', 'boat'])
  assert.deepEqual(waysFor(82, 'train'), ['train', 'bus', 'car', 'boat'])
  assert.deepEqual(waysFor(82, 'train', 'walk'), ['train', 'bus', 'car', 'walk', 'boat'])
  assert.deepEqual(waysFor(900, 'flight'), ['flight', 'train', 'bus', 'car', 'boat'])
})
