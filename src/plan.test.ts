import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { test } from 'node:test'
import { copenhagen } from './cities/copenhagen.ts'
import { cities, cityOf, cityWith, learn } from './cities/index.ts'
import { styleOf, usual } from './travel.ts'
import { mapOf, toPoint } from './maps.ts'
import { madeFor, type Part, type Trip } from './trips.ts'
import { addDayOut, daysOut, freeDays, takeOutDay, waiting } from './way.ts'
import { HOTEL, calendarOf, fitsOn, improveStepByStep, keepArranged, legBetween, planDays, putIn, schedule, swapsFor, walkingMinutes, wayBack, type Day } from './plan.ts'
import { clock } from './dates.ts'
import { describeSeason, isInSeason } from './places.ts'

const all = copenhagen.places.map((place) => place.id)
const [MON, , , THU, FRI, SAT, SUN] = [0, 1, 2, 3, 4, 5, 6].map((weekday): Day => ({ weekday, start: 600, stops: 4, walk: 30 }))
const isOpen = (days: string[][], calendar: Day[]) =>
  days.every((ids, d) => schedule(ids, calendar[d]).every((stop) => !stop.closed && !stop.late))

test('every pair of places in a city has a walk, the same both ways', () => {
  for (const { places } of cities)
    for (const { id: a } of places)
      for (const { id: b } of places) if (a !== b) assert.equal(legBetween(a, b).walk, legBetween(b, a).walk)
})

test('every city is complete, and no id is used twice', () => {
  const ids = cities.flatMap((city) => city.places.map((place) => place.id))
  assert.equal(new Set(ids).size, ids.length)
  for (const city of cities) {
    const [width, height] = mapOf(city.id).size
    for (const { at, photo } of [...city.places, ...city.cafes.map((cafe) => ({ ...cafe, photo: undefined }))]) {
      const [x, y] = toPoint(mapOf(city.id), at)
      assert.ok(x > 0 && x < width && y > 0 && y < height)
      if (photo) assert.ok(existsSync(`public/photos/${photo.file}`), photo.file)
    }
    assert.ok(city.places[0].photo) // the opening screen shows it
    // The photo on the list of guides and the large one on the first page, with their credits
    for (const { file, source } of [city.photo, city.hero]) assert.ok(existsSync(`public/photos/${file}`) && source.startsWith('https://'), file)
  }
})

test('a place says it was checked only with a real month and a web page', () => {
  const thisMonth = new Date().toISOString().slice(0, 7)
  for (const city of cities)
    for (const { id, checked, source } of [...city.places, ...city.cafes]) {
      if (checked) assert.ok(/^\d{4}-(0[1-9]|1[0-2])$/.test(checked) && checked <= thisMonth, id)
      if (source) assert.ok(source.startsWith('https://'), id)
    }
})

test('a full long weekend visits every place once, while it is open', () => {
  const weekdays = [FRI, SAT, SUN].map((day) => ({ ...day, stops: 5 }))
  for (const city of cities) {
    const ids = city.places.map((place) => place.id)
    const days = planDays(ids, weekdays)
    assert.deepEqual(days.flat().sort(), [...ids].sort())
    assert.ok(days.every((day) => day.length <= 5))
    assert.ok(isOpen(days, weekdays))
  }
})

test('closed days are avoided', () => {
  assert.deepEqual(planDays(['designmuseum'], [MON, THU]), [[], ['designmuseum']])
  assert.deepEqual(planDays(['designmuseum'], [MON]), [[]])
  assert.ok(schedule(['designmuseum'], MON)[0].closed)
})

test('one day takes what fits and leaves the rest', () => {
  assert.equal(planDays(all, [{ ...THU, stops: 5 }])[0].length, 5)
  assert.equal(planDays(all, [THU])[0].length, 4)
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
  const likes = { stops: 3, walk: 15 }
  const days = planDays(all, [{ ...FRI, ...likes, start: 540 }, { ...SAT, ...likes }])
  assert.ok(days.every((ids) => ids.length === 3))
  assert.equal(clock(schedule(days[0], { ...FRI, start: 540 })[0].arrive), '9:00')
  const longest = (ids: string[]) => Math.max(...schedule(ids, FRI).map((stop) => stop.leg?.walk ?? 0))
  assert.ok(longest(days[0]) <= longest(['kings-garden', 'grundtvig']))
})

test('days start and end at the hotel, and fit between arriving and leaving', () => {
  // By the Lakes. The streets aren't loaded here, so the walks are estimated
  const hotel = { name: 'Hotel', at: [55.6816, 12.5595] as [number, number] }
  const calendar: Day[] = [{ ...FRI, start: 14 * 60 + 10, hotel }, { ...SAT, hotel }, { ...SUN, end: 13 * 60, hotel }]
  const days = planDays(all, calendar)
  assert.ok(isOpen(days, calendar))
  assert.ok(days[1].length >= days[0].length && days[2].length > 0)
  days.forEach((ids, d) => {
    const stops = schedule(ids, calendar[d])
    assert.ok(stops[0].arrive >= calendar[d].start + stops[0].leg!.walk)
    assert.ok(d < 2 || stops.at(-1)!.leave + wayBack(stops, calendar[d])!.walk <= 13 * 60)
  })
  assert.equal(schedule(['round-tower'], { ...SAT, hotel })[0].arrive, 10 * 60 + 20)
  assert.deepEqual(legBetween('round-tower', HOTEL, hotel).path, legBetween(HOTEL, 'round-tower', hotel).path.toReversed())
  assert.ok(schedule(['glyptotek'], { ...SUN, end: 11 * 60 })[0].late)
  assert.deepEqual(planDays(['glyptotek'], [{ ...SUN, end: 11 * 60 }]), [[]])
})

test('a trip without dates goes by the usual hours, and a long one leaves its last days free', () => {
  const day: Day = { start: 600, stops: 4, walk: 30 }
  assert.deepEqual(planDays(['designmuseum'], [day]), [['designmuseum']])
  const month = Array.from({ length: 30 }, (_, i): Day => ({ ...day, weekday: i % 7 }))
  const days = planDays(all, month)
  assert.equal(days.length, 30)
  assert.deepEqual(days.flat().sort(), [...all].sort())
  assert.ok(isOpen(days, month))
})

test('the pace and children count', () => {
  assert.deepEqual(styleOf({}, usual), usual)
  assert.equal(styleOf({ pace: 'full' }, usual).stops, 5)
  assert.deepEqual(styleOf({ pace: 'calm', people: { adults: 2, children: 1 } }, usual), { start: 10, stops: 2, walk: 15 })
})

test('a plan for many places is nearly as good as trying everything', () => {
  const calendar = [FRI, SAT, SUN].map((day) => ({ ...day, stops: 5 }))
  const minutes = (days: string[][]) => days.reduce((sum, ids, d) => sum + walkingMinutes(schedule(ids, calendar[d]), calendar[d]), 0)
  // Two places 2 km out from the other eight, as Škocjanski zatok is from Koper: no single move gives them a day of their own
  const out = (i: number): [number, number] => (i < 2 ? [45.5 + i * 0.001, 13.725] : [45.5 + (i % 3) * 0.002, 13.7 + Math.floor(i / 3) * 0.003])
  learn('g2', { name: 'Town', country: 'Slovenia', at: [45.5, 13.7], zone: 'Europe/Ljubljana' }, Array.from({ length: 10 }, (_, i) => ({ id: `g2-${i}`, name: `${i}`, kind: 'See' as const, at: out(i), why: '', stay: 45 })))
  for (const { places } of [...cities, cityOf('g2')]) {
    const ids = places.slice(0, 12).map((place) => place.id)
    const [best, quick] = [planDays(ids, calendar), improveStepByStep(ids, calendar)]
    assert.deepEqual(quick.flat().sort(), [...ids].sort())
    assert.ok(isOpen(quick, calendar))
    assert.ok(minutes(quick) <= minutes(best) * 1.25, `${minutes(quick)} and ${minutes(best)}`)
  }
})

test('a city without a guide gets a plan for 60 places, also without its streets', () => {
  learn('g1', { name: 'Trieste', country: 'Italy', at: [45.65, 13.777], zone: 'Europe/Rome' }, Array.from({ length: 60 }, (_, i) => ({ id: `g1-${i}`, name: `${i}`, kind: 'See' as const, at: [45.64 + (i % 8) * 0.003, 13.76 + Math.floor(i / 8) * 0.004] as [number, number], why: '', stay: 45 })))
  const ids = cityOf('g1').places.map((place) => place.id)
  const calendar = Array.from({ length: 18 }, (): Day => ({ start: 600, stops: 4, walk: 30 }))
  const started = performance.now()
  const days = planDays(ids, calendar)
  assert.equal(days.length, 18)
  assert.deepEqual(days.flat().sort(), [...ids].sort())
  assert.ok(performance.now() - started < 4000, `${performance.now() - started} ms`)
})

test('a fixed time holds, and the day is planned around it', () => {
  const day: Day = { ...THU, times: { glyptotek: 13 * 60 } }
  const [plan] = planDays(['round-tower', 'glyptotek', 'kings-garden'], [day])
  const stops = schedule(plan, day)
  assert.equal(stops.find(({ place }) => place.id === 'glyptotek')!.arrive, 13 * 60)
  assert.equal(plan.length, 3)
  assert.ok(stops.every(({ missed, closed }) => !missed && !closed))
  // Too late for it
  const late = schedule(['round-tower', 'glyptotek'], { ...THU, times: { glyptotek: 600 } })[1]
  assert.equal(late.missed, late.arrive - 600)
  assert.ok(late.missed > 0)
  // Booked for the evening, after everything else
  assert.deepEqual(putIn(['round-tower', 'kings-garden'], 'hart', { ...THU, times: { hart: 20 * 60 } }).at(-1), 'hart')
  assert.deepEqual(planDays(['round-tower'], [{ ...THU, not: ['round-tower'] }, FRI]), [[], ['round-tower']])
})

test('a stop without an address happens on the way', () => {
  learn('copenhagen', undefined, [{ id: 'lunch', name: 'Lunch with Petra', kind: 'Do', at: copenhagen.at, why: '', stay: 60, own: true, anywhere: true }])
  const [a, lunch, b] = schedule(['round-tower', 'lunch', 'glyptotek'], THU)
  assert.equal(lunch.leg, undefined)
  assert.equal(lunch.arrive, a.leave)
  assert.equal(b.leg!.walk, legBetween('round-tower', 'glyptotek').walk)
})

test('days arranged by hand stay, whatever comes or goes', () => {
  const dates = { start: '2027-05-13', end: '2027-05-15' }
  const kept = ['round-tower', 'superkilen', 'kings-garden', 'assistens']
  const days = [['superkilen', 'round-tower'], ['kings-garden'], []]
  const plan = { for: madeFor(dates, kept), days } // assistens was left out
  const calendar = [THU, FRI, SAT]
  assert.deepEqual(keepArranged(plan, dates, kept, calendar), days)
  // Another place goes where it fits, one that's gone is gone, and the order of the rest holds
  const now = keepArranged(plan, dates, ['round-tower', 'superkilen', 'assistens', 'glyptotek'], calendar)
  assert.deepEqual([...now.flat()].sort(), ['glyptotek', 'round-tower', 'superkilen'])
  assert.deepEqual(now[0].filter((id) => id !== 'glyptotek'), ['superkilen', 'round-tower'])
  // The whole trip moves
  assert.deepEqual(keepArranged(plan, { start: '2027-06-01', end: '2027-06-03' }, kept, calendar), days)
  // It starts a day later: each date keeps its own, and what was on the lost day finds room
  const later = keepArranged(plan, { start: '2027-05-14', end: '2027-05-15' }, kept, [FRI, SAT])
  assert.ok(later[0].includes('kings-garden'))
  assert.deepEqual(later.flat().sort(), ['kings-garden', 'round-tower', 'superkilen'])
  // It starts a day sooner, and the extra day has room for what was left out
  const sooner = keepArranged(plan, { start: '2027-05-12', end: '2027-05-15' }, kept, [THU, THU, FRI, SAT])
  assert.deepEqual(sooner[1].filter((id) => id !== 'assistens'), days[0])
  assert.ok(sooner.flat().includes('assistens'))
})

test('a place out of season is left out of the plan on those days, and planned on the others', () => {
  // The city beach in Koper is open in July and August
  const [june, july] = [6, 7].map((month): Day => ({ ...FRI, month }))
  assert.deepEqual(planDays(['koper-beach'], [june, july]), [[], ['koper-beach']])
  assert.deepEqual(planDays(['koper-beach'], [june]), [[]])
  assert.ok(schedule(['koper-beach'], june)[0].closed)
  // Without dates, the month isn't known and it may be open
  assert.deepEqual(planDays(['koper-beach'], [{ start: 600, stops: 4, walk: 30 }]), [['koper-beach']])
  assert.deepEqual([[11, 3], [7, 8]].map((months) => [1, 6, 7, 11].filter((month) => isInSeason({ months: months as [number, number] }, month))), [[1, 11], [7]])
  assert.deepEqual([[4, 10], [7, 8], [8, 8], [11, 3], [12, 1]].map((months) => describeSeason(months as [number, number])), [
    'Open April to October',
    'Open in July and August',
    'Open in August',
    'Open November to March',
    'Open in December and January',
  ])
})

test('a day out plans only the places of its town, from where the bus stops, and the other days only the rest', () => {
  const part = (more: Partial<Part> = {}): Part => ({ id: 'p', city: 'piran', dates: { start: '2027-07-05', end: '2027-07-08' }, kept: ['tartini-square', 'punta', 'st-george-piran', 'fiesa'], plan: null, progress: null, dismissed: [], ...more })
  const trip = (part: Part): Trip => ({ id: 't', parts: [part], updated: 1 })
  // An old trip plans as it did, without anything new on its days
  assert.ok(calendarOf(trip(part()), part()).every((day) => !day.not && !day.city))
  const [stops, picked] = [4, { day: 2, city: 'izola' }]
  const added = { ...part(), ...addDayOut(part(), picked, stops) }
  assert.deepEqual(added.kept.slice(4), ['parenzana-izola', 'manzioli-square', 'gostilna-bujol', 'st-maurus'])
  const calendar = calendarOf(trip(added), added)
  assert.equal(calendar[2].city, 'izola')
  assert.equal(calendar[2].hotel!.name, 'the bus stop')
  // From 10:00, 30 minutes on the bus and 5 to get going
  assert.equal(calendar[2].start, 10 * 60 + 35)
  const days = planDays(added.kept, calendar)
  assert.deepEqual([...days[2]].sort(), added.kept.slice(4).sort())
  assert.deepEqual(days.toSpliced(2, 1).flat().sort(), added.kept.slice(0, 4).sort())
  // By hand, a place of Piran that was on that day goes to another, and the Izola ones only there
  const plan = { for: madeFor(added.dates, part().kept), days: [['punta'], [], ['tartini-square', 'st-george-piran', 'fiesa'], []] }
  const arranged = keepArranged(plan, added.dates, added.kept, calendar)
  assert.deepEqual([...arranged[2]].sort(), added.kept.slice(4).sort())
  assert.deepEqual(arranged.toSpliced(2, 1).flat().sort(), part().kept.toSorted())
  // Swaps stay in the town of the day
  for (const swap of swapsFor(days, 2, 0, calendar)) assert.equal(cityWith(swap.place.id).id, 'izola')
  // A day out that no longer fits is ignored, and its places wait
  const moved = { ...added, arrive: 600, out: [{ day: 0, city: 'izola' }, { day: 9, city: 'koper' }] }
  assert.deepEqual(daysOut(trip(moved), moved), [])
  assert.ok(planDays(moved.kept, calendarOf(trip(moved), moved)).flat().every((id) => cityWith(id).id === 'piran'))
  // Taking it out takes its places too
  learn('izola', undefined, [{ id: 'izola-own', name: 'Ice cream', kind: 'Do', at: [45.5385, 13.6582], why: '', stay: 30, own: true }])
  const own = { ...added, kept: [...added.kept, 'izola-own'], added: [{ id: 'izola-own', name: 'Ice cream', kind: 'Do' as const, at: [45.5385, 13.6582] as [number, number], why: '', stay: 30, own: true as const }] }
  assert.deepEqual(takeOutDay(own, 'izola'), { out: [], kept: part().kept, added: [] })
  // Kept there while the day out doesn't fit: not shown, so not counted
  assert.deepEqual(waiting(trip(moved), moved), added.kept.slice(4))
  assert.deepEqual(waiting(trip(added), added), [])
  // On a day they arrive, there's no room for a day out
  assert.deepEqual(freeDays(trip(moved), moved, 'izola'), { free: [1, 2, 3], why: 'You arrive on Monday 5.', short: { 0: 'you arrive' } })
})

test('a place can only move to a day that still has time for it', () => {
  // Leaving at 6:00 for a 9:00 flight, from a day that starts at 10:00
  assert.equal(fitsOn('round-tower', { ...THU, end: 6 * 60 }), false)
  // Arriving at 21:30, too late for anything
  assert.equal(fitsOn('round-tower', { ...THU, start: 21.5 * 60 }), false)
  // Part of a day is enough
  assert.ok(fitsOn('round-tower', { ...THU, end: 13 * 60 }))
  assert.ok(fitsOn('round-tower', { ...THU, start: 16 * 60 }))
})
