import { cityWith, places } from './cities/index.ts'
import copenhagen from './maps/copenhagen.json' with { type: 'json' }
import ljubljana from './maps/ljubljana.json' with { type: 'json' }
import type { Place } from './places.ts'
import { travel } from './travel.ts'

export type Point = [x: number, y: number]
export type Leg = { walk: number; ferry: number; streets: string[]; path: Point[] }
export type CityMap = {
  origin: [north: number, west: number, perLat: number, perLon: number]
  size: Point
  water: string
  parks: string
  main: string
  minor: string
  labels: [name: string, x: number, y: number][]
  places: Record<string, Point>
  walks: Record<string, Leg>
}
const maps = { copenhagen, ljubljana } as unknown as Record<string, CityMap>
export const mapOf = (city: string) => maps[city] ?? maps.copenhagen
export const pointOf = (id: string) => mapOf(cityWith(id).id).places[id]

/** Times are minutes after midnight. `leg` is the way here from the stop before. */
export type Stop = { place: Place; arrive: number; leave: number; closed: boolean; leg?: Leg; cost: number }

export const dayStart = () => travel.start * 60
const DAY_END = 19 * 60
const FERRY_WAIT = 10
// A good time to arrive for each kind of meal
const MEAL_TIMES = { breakfast: [0, 10.5 * 60], lunch: [11.5 * 60, 13.5 * 60], drinks: [15 * 60, 24 * 60] }

const byId = new Map(places.map((place) => [place.id, place]))

export function legBetween(from: string, to: string): Leg {
  if (from === to) return { walk: 0, ferry: 0, streets: [], path: [] }
  const { walks } = mapOf(cityWith(from).id)
  const there = walks[`${from}|${to}`]
  if (there) return there
  const back = walks[`${to}|${from}`]
  if (!back) throw new Error(`No walk between ${from} and ${to}: run scripts/build_map.py for that city`)
  return { ...back, streets: [...back.streets].reverse(), path: [...back.path].reverse() }
}

/** Where and when a day continues from. Without one it starts at the usual time, at the first stop. */
export type Origin = { id?: string; leave: number }

/** `weekday` is 0 for Monday. Cost is in "minutes of annoyance": walking, waiting and badly timed meals. */
function nextStop(before: Stop[], id: string, weekday: number, origin?: Origin): Stop {
  const place = byId.get(id)!
  const previous = before.at(-1)
  const last = previous ? { id: previous.place.id, leave: previous.leave } : origin
  const leg = last?.id && last.id !== id ? legBetween(last.id, id) : undefined
  const minutes = leg ? leg.walk + (leg.ferry && leg.ferry + FERRY_WAIT) : 0
  const ready = last ? Math.ceil((last.leave + minutes) / 5) * 5 : dayStart()
  const hours = place.hours[weekday]
  const arrive = hours ? Math.max(ready, hours[0] * 60) : ready
  const leave = arrive + place.stay
  let cost = minutes + (arrive - ready) / 2 + Math.max(0, leave - DAY_END) * 2
  // Longer than they like to walk: possible, but only if it saves a lot elsewhere
  if (leg) cost += Math.max(0, leg.walk - travel.walk) * 2
  if (place.meal) {
    const [from, to] = MEAL_TIMES[place.meal]
    if (arrive < from || arrive > to) cost += 40
    if (before.some((stop) => stop.place.meal === place.meal)) cost += 60
  }
  return { place, arrive, leave, closed: !hours || leave > hours[1] * 60, leg, cost }
}

export function schedule(ids: string[], weekday: number, origin?: Origin): Stop[] {
  const stops: Stop[] = []
  for (const id of ids) stops.push(nextStop(stops, id, weekday, origin))
  return stops
}

export const walkingMinutes = (stops: Stop[]) => stops.reduce((sum, stop) => sum + (stop.leg?.walk ?? 0), 0)

/** The cheapest order for one day in which everything is open, or undefined if there is none. */
export function bestOrder(ids: string[], weekday: number) {
  let best: { ids: string[]; cost: number } | undefined
  const visit = (stops: Stop[], rest: string[], cost: number) => {
    if (best && cost >= best.cost) return
    if (!rest.length) best = { ids: stops.map((stop) => stop.place.id), cost }
    for (const id of rest) {
      const stop = nextStop(stops, id, weekday)
      if (!stop.closed) visit([...stops, stop], rest.filter((other) => other !== id), cost + stop.cost)
    }
  }
  visit([], ids, 0)
  return best
}

/**
 * Splits places over the days, for the least total cost. Anything that can't fit is left out.
 * ponytail: tries every split, so work grows 3x per kept place. Fine for a list of 13;
 * cluster by neighbourhood first once a city has more than about 15.
 */
export function planDays(ids: string[], weekdays: number[]): string[][] {
  const all = 1 << ids.length
  const count = (set: number) => ids.filter((_, i) => set & (1 << i)).length
  const days = weekdays.map((weekday, index) => {
    const cost = new Float64Array(all).fill(Infinity)
    const order: string[][] = []
    for (let set = 0; set < all; set++) {
      const size = count(set)
      if (size > travel.stops) continue
      const best = bestOrder(ids.filter((_, i) => set & (1 << i)), weekday)
      if (!best) continue
      order[set] = best.ids
      // Squaring evens out the days; the small extra puts a spare day at the end
      cost[set] = best.cost + 8 * size ** 2 + index * size * 0.1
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

export type Swap = { place: Place; days: string[][]; minutes: number; fromDay?: number }

/** Places that could take over one stop, nearest first. One from another day trades places with it. */
export function swapsFor(days: string[][], day: number, stop: number, weekdays: number[]): Swap[] {
  const isOpen = (ids: string[], d: number) => schedule(ids, weekdays[d]).every((s) => !s.closed)
  return cityWith(days[day][stop])
    .places.filter((place) => !days[day].includes(place.id))
    .map((place) => {
      const old = days[day][stop]
      const fromDay = days.findIndex((ids) => ids.includes(place.id))
      const swapped = days.map((ids, d) =>
        d === day ? ids.with(stop, place.id) : d === fromDay ? ids.with(ids.indexOf(place.id), old) : ids,
      )
      return {
        place,
        days: swapped,
        minutes: walkingMinutes(schedule(swapped[day], weekdays[day])),
        fromDay: fromDay < 0 ? undefined : fromDay,
      }
    })
    .filter((swap) => isOpen(swap.days[day], day) && (swap.fromDay === undefined || isOpen(swap.days[swap.fromDay], swap.fromDay)))
    .sort((a, b) => a.minutes - b.minutes)
    .slice(0, 4)
}

export const clock = (minutes: number) =>
  `${Math.floor(minutes / 60)}:${String(minutes % 60).padStart(2, '0')}`

export function describeLeg({ walk, ferry }: Leg) {
  if (ferry) return `${walk} min walk and ${ferry} min on the harbour bus`
  return walk > travel.walk ? `${walk} min walk, or take a bus` : `${walk} min walk`
}
