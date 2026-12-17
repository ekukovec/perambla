import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { test } from 'node:test'
import { copenhagen } from './cities/copenhagen.ts'
import { cities, places } from './cities/index.ts'
import { HOTEL, clock, legBetween, mapOf, planDays, schedule, swapsFor, toPoint, wayBack, type Day } from './plan.ts'
import { travel, usual } from './travel.ts'

const all = copenhagen.places.map((place) => place.id)
const [MON, , , THU, FRI, SAT, SUN] = [0, 1, 2, 3, 4, 5, 6].map((weekday): Day => ({ weekday, start: 600 }))
const isOpen = (days: string[][], calendar: Day[]) =>
  days.every((ids, d) => schedule(ids, calendar[d]).every((stop) => !stop.closed && !stop.late))

test('every pair of places in a city has a walk, the same both ways', () => {
  for (const { places } of cities)
    for (const { id: a } of places)
      for (const { id: b } of places) if (a !== b) assert.equal(legBetween(a, b).walk, legBetween(b, a).walk)
})

test('every city is complete, and no id is used twice', () => {
  assert.equal(new Set(places.map((place) => place.id)).size, places.length)
  for (const city of cities) {
    const [width, height] = mapOf(city.id).size
    for (const { at, photo } of [...city.places, ...city.cafes.map((cafe) => ({ ...cafe, photo: undefined }))]) {
      const [x, y] = toPoint(mapOf(city.id), at)
      assert.ok(x > 0 && x < width && y > 0 && y < height)
      if (photo) assert.ok(existsSync(`public/photos/${photo.file}`), photo.file)
    }
    assert.ok(city.places[0].photo) // the opening screen shows it
  }
})

test('a full long weekend visits every place once, while it is open', () => {
  Object.assign(travel, { stops: 5 })
  const weekdays = [FRI, SAT, SUN]
  for (const city of cities) {
    const ids = city.places.map((place) => place.id)
    const days = planDays(ids, weekdays)
    assert.deepEqual(days.flat().sort(), [...ids].sort())
    assert.ok(days.every((day) => day.length <= travel.stops))
    assert.ok(isOpen(days, weekdays))
  }
})

test('closed days are avoided', () => {
  assert.deepEqual(planDays(['designmuseum'], [MON, THU]), [[], ['designmuseum']])
  assert.deepEqual(planDays(['designmuseum'], [MON]), [[]])
  assert.ok(schedule(['designmuseum'], MON)[0].closed)
})

test('one day takes what fits and leaves the rest', () => {
  const [day] = planDays(all, [THU])
  assert.equal(day.length, 5)
  Object.assign(travel, usual)
  assert.equal(planDays(all, [THU])[0].length, usual.stops)
})

test('few places are spread out, with the spare day last', () => {
  assert.deepEqual(planDays(['round-tower', 'superkilen'], [THU, FRI, SAT]).map((ids) => ids.length), [1, 1, 0])
  assert.deepEqual(planDays([], [THU, FRI]), [[], []])
})

test('swaps keep every stop open and trade between days', () => {
  const weekdays = [FRI, SAT]
  const days = planDays(['round-tower', 'kings-garden', 'assistens', 'superkilen'], weekdays)
  const swaps = swapsFor(days, 0, 0, weekdays)
  assert.ok(swaps.length > 0)
  for (const swap of swaps) {
    assert.ok(isOpen(swap.days, weekdays))
    assert.equal(new Set(swap.days.flat()).size, 4)
  }
})

test('the plan follows how someone likes to travel', () => {
  Object.assign(travel, { stops: 3, walk: 15 })
  const days = planDays(all, [{ ...FRI, start: 540 }, SAT])
  assert.ok(days.every((ids) => ids.length === 3))
  assert.equal(clock(schedule(days[0], { ...FRI, start: 540 })[0].arrive), '9:00')
  const longest = (ids: string[]) => Math.max(...schedule(ids, FRI).map((stop) => stop.leg?.walk ?? 0))
  const short = longest(days[0])
  Object.assign(travel, usual)
  assert.ok(short <= longest(['kings-garden', 'grundtvig']))
})

test('days start and end at the hotel, and fit between arriving and leaving', () => {
  // By the Lakes, with a known walk to one place and the rest estimated
  const path: [number, number][] = [[4000, 5000], [4400, 5400]]
  const hotel = { name: 'Hotel', at: [55.6816, 12.5595] as [number, number], walks: { 'round-tower': { walk: 14, ferry: 0, streets: ['Nørregade'], path } } }
  const calendar: Day[] = [{ ...FRI, start: 14 * 60 + 10, hotel }, { ...SAT, hotel }, { ...SUN, end: 13 * 60, hotel }]
  const days = planDays(all, calendar)
  assert.ok(isOpen(days, calendar))
  assert.ok(days[1].length >= days[0].length && days[2].length > 0)
  days.forEach((ids, d) => {
    const stops = schedule(ids, calendar[d])
    assert.ok(stops[0].arrive >= calendar[d].start + stops[0].leg!.walk)
    assert.ok(d < 2 || stops.at(-1)!.leave + wayBack(stops, calendar[d])!.walk <= 13 * 60)
  })
  assert.equal(schedule(['round-tower'], { ...SAT, hotel })[0].arrive, 10 * 60 + 15)
  assert.deepEqual(legBetween('round-tower', HOTEL, hotel).path, [...path].reverse())
  assert.ok(schedule(['glyptotek'], { ...SUN, end: 11 * 60 })[0].late)
  assert.deepEqual(planDays(['glyptotek'], [{ ...SUN, end: 11 * 60 }]), [[]])
})
