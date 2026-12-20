import { cityWith, isPlace, placeOf } from './cities/index.ts'
import { addDays, countDays, hasDates, weekdayIndex, type Dates } from './dates.ts'
import { mapOf, onStreets, pointOf, toPoint, walkBetween } from './maps.ts'
import { isInSeason, type Hours, type Place } from './places.ts'
import { styleOf, travel } from './travel.ts'
import type { Edited, Hotel, Leg, Part, Trip } from './trips.ts'
import { daysOut, hop, limitsOf, nearbyGuides, stopOf } from './way.ts'

/**
 * What a day has to work with. Without dates there's no `weekday` or `month`, which counts from 1. `end` is when they leave the city, if that's today. `stops` and `walk` are how the
 * person who made the trip likes to travel. `times` are when to be at places with a fixed time, by id, and `not` are
 * the ones that belong on another day. On a day out, `city` is the town nearby, and `hotel` where the bus arrives there.
 */
export type Day = { weekday?: number; month?: number; start: number; end?: number; hotel?: Hotel; stops: number; walk: number; times?: Record<string, number>; not?: string[]; city?: string }

/**
 * Times are minutes after midnight. `leg` is the way here from the stop before, or from the hotel.
 * `late` means there's no time for it before leaving the city. `missed` is how many minutes after its fixed time it is.
 */
export type Stop = { place: Place; arrive: number; leave: number; closed: boolean; late: boolean; fixed?: number; missed: number; leg?: Leg; cost: number }

/** Stands in for a place id */
export const HOTEL = 'hotel'
const DAY_END = 19 * 60
const LATEST = 22 * 60 // never plan anything beyond this
const FERRY_WAIT = 10
// A good time to arrive for each kind of meal
const MEAL_TIMES = { breakfast: [0, 10.5 * 60], lunch: [11.5 * 60, 13.5 * 60], drinks: [15 * 60, 24 * 60] }

/** When a place is open: never outside its months. While the weekday isn't known, its usual hours. */
export const hoursOn = (place: Pick<Place, 'hours' | 'months'>, weekday?: number, month?: number): Hours =>
  !isInSeason(place, month) ? null : weekday === undefined ? (place.hours.find(Boolean) ?? null) : place.hours[weekday]

const reversed = (leg: Leg): Leg => ({ ...leg, streets: [...leg.streets].reverse(), path: [...leg.path].reverse() })

const legs = new Map<string, Leg>()
/** Plans that were made already, because more than one screen asks for the same one */
const plans = new Map<string, string[][]>()
onStreets(() => {
  legs.clear()
  plans.clear()
})

export function legBetween(from: string, to: string, hotel?: Hotel): Leg {
  if (from === to || placeOf(from)?.anywhere || placeOf(to)?.anywhere) return { walk: 0, ferry: 0, streets: [], path: [] }
  const key = [from, to, (from === HOTEL || to === HOTEL) && hotel?.at].join('|')
  const known = legs.get(key)
  if (known) return known
  const { id } = cityWith(from === HOTEL ? to : from)
  const map = mapOf(id)
  const [there, back] = [map.walks[`${from}|${to}`], map.walks[`${to}|${from}`]]
  const at = (end: string) => (end === HOTEL ? toPoint(map, hotel!.at) : pointOf(end))
  // Guides know the walks between their own places. The harbour bus is only in those, so from anywhere else it takes
  // a walk to one of them first
  const viaFerry = (start: string, end: string) =>
    Object.entries(map.walks).flatMap(([pair, ride]) => {
      const [a, b] = pair.split('|')
      if (!ride.ferry || (a !== end && b !== end)) return []
      const first = walkBetween(id, at(start), pointOf(a === end ? b : a))
      const rest = a === end ? reversed(ride) : ride
      return [{ walk: first.walk + rest.walk, ferry: rest.ferry, streets: rest.streets, path: [...first.path, ...rest.path] }]
    })
  const shortest = () =>
    [...viaFerry(from, to), ...viaFerry(to, from).map(reversed)].reduce(
      (best, leg) => (minutesOf(leg) < minutesOf(best) ? leg : best),
      walkBetween(id, at(from), at(to)),
    )
  const leg = there ?? (back ? reversed(back) : shortest())
  legs.set(key, leg)
  return leg
}

/** To the next five minutes */
export const roundUp = (minutes: number) => Math.ceil(minutes / 5) * 5
export const minutesOf = ({ walk, ferry }: Leg) => walk + (ferry && ferry + FERRY_WAIT)
const minutesHome = (id: string, { hotel }: Day) => (hotel ? minutesOf(legBetween(id, HOTEL, hotel)) : 0)

/** The walk back to the hotel after the last stop */
export function wayBack(stops: Stop[], { hotel }: Day) {
  const last = stops.findLast(({ place }) => !place.anywhere)
  return hotel && last ? legBetween(last.place.id, HOTEL, hotel) : undefined
}

/** Where and when a day continues from. Without a hotel, it starts at the first stop. */
export type Origin = { id?: string; leave: number }
export const startOf = ({ start, hotel }: Day): Origin => ({ id: hotel && HOTEL, leave: start })

/** Cost is in "minutes of annoyance": walking, waiting and badly timed meals. */
function nextStop(before: Stop[], id: string, day: Day, origin: Origin): Stop {
  const place = placeOf(id)!
  const previous = before.at(-1)
  // A stop without an address is wherever they are, so the walk is from the one before that
  const from = before.findLast((stop) => !stop.place.anywhere)?.place.id ?? origin.id
  const last = { id: from, leave: previous?.leave ?? origin.leave }
  const leg = last.id && last.id !== id && !place.anywhere ? legBetween(last.id, id, day.hotel) : undefined
  const minutes = leg ? minutesOf(leg) : 0
  const ready = roundUp(last.leave + minutes)
  const hours = hoursOn(place, day.weekday, day.month)
  const fixed = day.times?.[id]
  const arrive = fixed !== undefined ? Math.max(ready, fixed) : hours ? Math.max(ready, hours[0] * 60) : ready
  const leave = arrive + place.stay
  // Time before something booked is free time, and an evening that someone chose is fine
  const missed = fixed === undefined ? 0 : arrive - fixed
  let cost = minutes + (fixed === undefined ? (arrive - ready) / 2 + Math.max(0, leave - DAY_END) * 2 : missed * 5)
  // Longer than they like to walk: possible, but only if it saves a lot elsewhere
  if (leg) cost += Math.max(0, leg.walk - day.walk) * 2
  if (place.meal && fixed === undefined) {
    const [from, to] = MEAL_TIMES[place.meal]
    if (arrive < from || arrive > to) cost += 40
    if (before.some((stop) => stop.place.meal === place.meal)) cost += 60
  }
  const late = day.end !== undefined && leave + minutesHome(id, day) > day.end
  return { place, arrive, leave, closed: !hours || arrive < hours[0] * 60 || (hours[1] < 24 && leave > hours[1] * 60), late, ...(fixed !== undefined && { fixed }), missed, leg, cost }
}

export function schedule(ids: string[], day: Day, origin = startOf(day)): Stop[] {
  const stops: Stop[] = []
  for (const id of ids) stops.push(nextStop(stops, id, day, origin))
  return stops
}

export const walkingMinutes = (stops: Stop[], day: Day) =>
  stops.reduce((sum, stop) => sum + (stop.leg?.walk ?? 0), wayBack(stops, day)?.walk ?? 0)

/** "Minutes of annoyance" for the way back to the hotel */
export function costHome(stops: Stop[], day: Day) {
  const back = wayBack(stops, day)
  return back ? minutesOf(back) : 0
}

/** Whether a place has time on a day at all, on its own: not when they leave too early or arrive too late */
export function fitsOn(id: string, day: Day) {
  const [stop] = schedule([id], day)
  return !stop.late && stop.leave <= LATEST
}

/** The cheapest order for one day in which everything is open, or undefined if there is none. */
export function bestOrder(ids: string[], day: Day) {
  if (day.not?.some((id) => ids.includes(id))) return
  let best: { ids: string[]; cost: number } | undefined
  const visit = (stops: Stop[], rest: string[], cost: number) => {
    if (best && cost >= best.cost) return
    if (!rest.length) {
      const total = cost + costHome(stops, day)
      if (!best || total < best.cost) best = { ids: stops.map((stop) => stop.place.id), cost: total }
    }
    for (const id of rest) {
      const stop = nextStop(stops, id, day, startOf(day))
      const isPossible = stop.fixed !== undefined || (!stop.closed && stop.leave <= LATEST)
      if (isPossible && !stop.late) visit([...stops, stop], rest.filter((other) => other !== id), cost + stop.cost)
    }
  }
  visit([], ids, 0)
  return best
}

/** Splits places over the days, for the least total cost. Anything that can't fit is left out. */
export function planDays(ids: string[], trip: Day[]): string[][] {
  const key = JSON.stringify([ids, trip])
  const known = plans.get(key)
  if (known) return known
  // On a long trip there's nothing left for the last days, so they don't need to be tried
  const calendar = trip.slice(0, ids.length + 7)
  const planned = ids.length <= 13 ? tryEverySplit(ids, calendar) : improveStepByStep(ids, calendar)
  const days = trip.map((_, i) => planned[i] ?? [])
  if (plans.size > 100) plans.clear()
  plans.set(key, days)
  return days
}

// Squaring evens out the days; the small extra puts a spare day at the end
const spreadCost = (stops: number, day: number) => 8 * stops ** 2 + day * stops * 0.1

/** The best plan there is. The work grows 3 times with every place, so this is only for up to 13 or so. */
function tryEverySplit(ids: string[], calendar: Day[]): string[][] {
  const all = 1 << ids.length
  const count = (set: number) => ids.filter((_, i) => set & (1 << i)).length
  const days = calendar.map((day, index) => {
    const cost = new Float64Array(all).fill(Infinity)
    const order: string[][] = []
    for (let set = 0; set < all; set++) {
      const size = count(set)
      if (size > calendar[index].stops) continue
      const best = bestOrder(ids.filter((_, i) => set & (1 << i)), day)
      if (!best) continue
      order[set] = best.ids
      cost[set] = best.cost + spreadCost(size, index)
    }
    return { cost, order }
  })

  // total[set]: the lowest cost of visiting exactly that set in the days so far
  let total = new Float64Array(all).fill(Infinity)
  total[0] = 0
  const picks = days.map(({ cost }) => {
    const next = new Float64Array(all).fill(Infinity)
    const pick = new Int32Array(all)
    for (let set = 0; set < all; set++) {
      for (let today = set; ; today = (today - 1) & set) {
        const sum = total[set ^ today] + cost[today]
        if (sum < next[set]) {
          next[set] = sum
          pick[set] = today
        }
        if (!today) break
      }
    }
    total = next
    return pick
  })

  const score = (set: number) => total[set] + 1000 * (ids.length - count(set))
  let set = 0
  for (let other = 1; other < all; other++) if (score(other) < score(set)) set = other
  return days
    .map((day, i) => [day, picks[i]] as const)
    .reverse()
    .map(([day, pick]) => {
      const today = pick[set]
      set ^= today
      return day.order[today]
    })
    .reverse()
}

/**
 * A good plan for many places: each goes where it costs the least, and then single places move, trade days or get a day
 * of their own for as long as that helps.
 */
export function improveStepByStep(ids: string[], calendar: Day[]): string[][] {
  const days: string[][] = calendar.map(() => [])
  const known = new Map<string, { ids: string[]; cost: number }>()
  const plan = (list: string[], day: number) => {
    const key = [day, ...[...list].sort()].join(' ')
    let found = known.get(key)
    if (!found) {
      const best = list.length <= calendar[day].stops ? bestOrder(list, calendar[day]) : undefined
      found = best ? { ids: best.ids, cost: best.cost + spreadCost(list.length, day) } : { ids: [], cost: Infinity }
      known.set(key, found)
    }
    return found
  }
  const costOf = (day: number) => plan(days[day], day).cost
  const fill = () => {
    const left = ids.filter((id) => !days.some((day) => day.includes(id)))
    while (left.length) {
      let best = { cost: Infinity, day: 0, id: '' }
      for (const id of left)
        for (let day = 0; day < days.length; day++) {
          const cost = plan([...days[day], id], day).cost - costOf(day)
          if (cost < best.cost) best = { cost, day, id }
        }
      if (!best.id) return
      days[best.day] = [...days[best.day], best.id]
      left.splice(left.indexOf(best.id), 1)
    }
  }
  const improve = () => {
    let isBetter = false
    const attempt = (a: number, b: number, nextA: string[], nextB: string[]) => {
      if (plan(nextA, a).cost + plan(nextB, b).cost > costOf(a) + costOf(b) - 0.01) return false
      days[a] = nextA
      days[b] = nextB
      return (isBetter = true)
    }
    for (let a = 0; a < days.length; a++)
      for (const id of [...days[a]])
        for (let b = 0; b < days.length; b++) {
          if (a === b || !days[a].includes(id)) continue
          const rest = days[a].filter((other) => other !== id)
          if (attempt(a, b, rest, [...days[b], id])) continue
          for (const other of days[b]) if (attempt(a, b, [...rest, other], [...days[b].filter((one) => one !== other), id])) break
        }
    return isBetter
  }
  // A place far from the others can end up on a day that no single move or trade empties: try it on a day of its own,
  // with the rest of that day put back where they fit best
  const alone = () => {
    const count = days.flat().length
    const total = () => days.reduce((sum, _, day) => sum + costOf(day), 0)
    for (let a = 0; a < days.length; a++)
      for (const id of days[a]) {
        const [before, was] = [[...days], total()]
        days[a] = [id]
        fill()
        // One that didn't fit before may fit now, which is better at any cost
        const placed = days.flat().length
        if (placed > count || (placed === count && total() < was - 0.01)) return true
        days.splice(0, days.length, ...before)
      }
    return false
  }
  fill()
  // Both kinds of step every round, as on a long trip single moves keep helping for all four rounds
  for (let round = 0; round < 4 && [improve(), alone()].includes(true); round++) fill()
  return days.map((list, day) => plan(list, day).ids)
}

const annoyance = (stops: Stop[], day: Day) => stops.reduce((sum, stop) => sum + stop.cost + (stop.closed || stop.late ? 500 : 0), costHome(stops, day))

/** A day with one more stop, where it fits best. The others keep their order. */
export function putIn(ids: string[], id: string, day: Day): string[] {
  const options = Array.from({ length: ids.length + 1 }, (_, i) => ids.toSpliced(i, 0, id))
  const cost = (list: string[]) => annoyance(schedule(list, day), day)
  return options.reduce((best, option) => (cost(option) < cost(best) ? option : best))
}

/**
 * The days that someone arranged by hand, after places or days came or went. What they arranged stays. New places, and
 * the ones from a day that's gone, go where they fit. What was left out before stays out, unless there are more days now.
 */
export function keepArranged({ for: before, days: old }: Edited, dates: Dates, kept: string[], calendar: Day[]): string[][] {
  const [start, count, ...known] = before.split(' ')
  // A trip that moved keeps its days. One that got longer or shorter keeps what was on each date
  const shift = Number(count) === calendar.length || Number.isNaN(Date.parse(start)) ? 0 : countDays({ start, end: dates.start }) - 1
  const isSameTrip = shift < old.length && addDays(start, shift) === dates.start && shift > -calendar.length
  const days = calendar.map((day, i) => (old[i + (isSameTrip ? shift : 0)] ?? []).filter((id) => kept.includes(id) && !day.not?.includes(id)))
  const wasLeftOut = (id: string) => calendar.length <= Number(count) && known.includes(id) && !old.flat().includes(id)
  for (const id of kept) {
    if (days.flat().includes(id) || wasLeftOut(id)) continue
    const options = days.flatMap((ids, i) => {
      if (ids.length >= calendar[i].stops || calendar[i].not?.includes(id)) return []
      const next = putIn(ids, id, calendar[i])
      const stop = schedule(next, calendar[i]).find(({ place }) => place.id === id)!
      if (stop.closed || stop.late || stop.leave > LATEST) return []
      return [{ i, next, cost: annoyance(schedule(next, calendar[i]), calendar[i]) - annoyance(schedule(ids, calendar[i]), calendar[i]) + 8 * ids.length }]
    })
    if (!options.length) continue
    const { i, next } = options.reduce((best, option) => (option.cost < best.cost ? option : best))
    days[i] = next
  }
  return days
}

export type Swap = { place: Place; days: string[][]; minutes: number; fromDay?: number }

/** Places that could take over one stop, nearest first. One from another day trades places with it. */
export function swapsFor(days: string[][], day: number, stop: number, calendar: Day[]): Swap[] {
  // A place in another town than that day's can't go there
  const isOpen = (ids: string[], d: number) => !calendar[d].not?.some((id) => ids.includes(id)) && schedule(ids, calendar[d]).every((s) => !s.closed && !s.late)
  const { places, town } = cityWith(days[day][stop])
  // Guides were chosen by hand. Anywhere else there can be a hundred, so a museum is swapped for something to see
  // What someone added or booked stays where it is
  const inPlan = days.flat().map((id) => placeOf(id)!).filter(({ id }) => calendar[day].times?.[id] === undefined)
  const others = town ? places.filter(({ kind }) => kind === placeOf(days[day][stop])!.kind) : places
  return [...new Set([...others, ...inPlan])]
    .filter((place) => !place.own && !days[day].includes(place.id))
    .map((place) => {
      const old = days[day][stop]
      const fromDay = days.findIndex((ids) => ids.includes(place.id))
      const swapped = days.map((ids, d) =>
        d === day ? ids.with(stop, place.id) : d === fromDay ? ids.with(ids.indexOf(place.id), old) : ids,
      )
      return {
        place,
        days: swapped,
        minutes: walkingMinutes(schedule(swapped[day], calendar[day]), calendar[day]),
        fromDay: fromDay < 0 ? undefined : fromDay,
      }
    })
    .filter((swap) => isOpen(swap.days[day], day) && (swap.fromDay === undefined || isOpen(swap.days[swap.fromDay], swap.fromDay)))
    .sort((a, b) => a.minutes - b.minutes)
    .slice(0, 4)
}

export function describeLeg({ walk, ferry }: Leg) {
  if (ferry) return `${walk} min walk and ${ferry} min on the harbour bus`
  return walk > travel.walk ? `${walk} min walk, or take a bus` : `${walk} min walk`
}

/** What the planner has to know about each day in a city */
export function calendarOf(trip: Trip, part: Part): Day[] {
  const { dates, hotel, details } = part
  const { start, stops, walk } = styleOf(trip, trip.group?.travel ?? travel)
  const times = timesOf(details)
  const outs = daysOut(trip, part)
  // What is kept in a town nearby is for a day out there, and never for a day here
  const near = nearbyGuides(part.city).map(({ id }) => id)
  const kept = part.kept.filter(isPlace)
  const townOf = (id: string) => (near.includes(cityWith(id).id) ? cityWith(id).id : part.city)
  return limitsOf(trip, part).map((limit, i) => {
    const out = outs.find(({ day }) => day === i)
    const not = kept.filter((id) => townOf(id) !== (out?.city ?? part.city))
    const first = Math.max(start * 60, limit.start ?? 0)
    const ride = out && hop(part.city, out.city)
    return {
      ...(hasDates(dates) && { weekday: weekdayIndex(addDays(dates.start, i)), month: Number(addDays(dates.start, i).slice(5, 7)) }),
      start: ride ? first + ride.minutes + ride.after : first,
      end: limit.end,
      hotel: out ? stopOf(out.city) : hotel,
      stops: limit.away ? 0 : stops,
      walk,
      ...(times && { times }),
      ...(not.length > 0 && { not }),
      ...(out && { city: out.city }),
    }
  })
}

/** The fixed times among what someone noted about their stops */
export function timesOf(details: Part['details']) {
  const fixed = Object.entries(details ?? {}).flatMap(([id, { time }]) => (time === undefined ? [] : [[id, time] as const]))
  return fixed.length ? Object.fromEntries(fixed) : undefined
}
