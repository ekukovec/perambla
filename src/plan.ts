import { cityWith, places } from './cities/index.ts'
import copenhagen from './maps/copenhagen.json' with { type: 'json' }
import ljubljana from './maps/ljubljana.json' with { type: 'json' }
import type { Hours, Place } from './places.ts'
import { travel } from './travel.ts'
import type { Hotel, Leg, Point } from './trips.ts'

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

export const toPoint = (map: CityMap, [lat, lon]: [number, number]): Point => {
  const [north, west, perLat, perLon] = map.origin
  return [(lon - west) * perLon, (north - lat) * perLat]
}

/** Streets bend, so a walk is about 1.3 times the straight line, at 75 metres a minute. */
export const roughMinutes = (a: Point, b: Point) =>
  Math.max(1, Math.round((Math.hypot(a[0] - b[0], a[1] - b[1]) * 1.3) / 75))

/**
 * What a day has to work with. Without dates there's no `weekday`. `end` is when they leave the city, if that's today. `stops` and `walk` are how the
 * person who made the trip likes to travel.
 */
export type Day = { weekday?: number; start: number; end?: number; hotel?: Hotel; stops: number; walk: number }

/**
 * Times are minutes after midnight. `leg` is the way here from the stop before, or from the hotel.
 * `late` means there's no time for it before leaving the city.
 */
export type Stop = { place: Place; arrive: number; leave: number; closed: boolean; late: boolean; leg?: Leg; cost: number }

/** Stands in for a place id */
export const HOTEL = 'hotel'
const DAY_END = 19 * 60
const LATEST = 22 * 60 // never plan anything beyond this
const FERRY_WAIT = 10
// A good time to arrive for each kind of meal
const MEAL_TIMES = { breakfast: [0, 10.5 * 60], lunch: [11.5 * 60, 13.5 * 60], drinks: [15 * 60, 24 * 60] }

/** When a place is open. While the weekday isn't known, its usual hours. */
export const hoursOn = ({ hours }: Pick<Place, 'hours'>, weekday?: number): Hours =>
  weekday === undefined ? (hours.find(Boolean) ?? null) : hours[weekday]

const byId = new Map(places.map((place) => [place.id, place]))

const reversed = (leg: Leg): Leg => ({ ...leg, streets: [...leg.streets].reverse(), path: [...leg.path].reverse() })

function fromHotel({ at, walks }: Hotel, id: string): Leg {
  if (walks[id]) return walks[id]
  // A place added to the guide after the hotel was saved
  const path = [toPoint(mapOf(cityWith(id).id), at), pointOf(id)]
  return { walk: roughMinutes(path[0], path[1]), ferry: 0, streets: [], path }
}

export function legBetween(from: string, to: string, hotel?: Hotel): Leg {
  if (from === to) return { walk: 0, ferry: 0, streets: [], path: [] }
  if (hotel && from === HOTEL) return fromHotel(hotel, to)
  if (hotel && to === HOTEL) return reversed(fromHotel(hotel, from))
  const { walks } = mapOf(cityWith(from).id)
  const there = walks[`${from}|${to}`]
  if (there) return there
  const back = walks[`${to}|${from}`]
  if (!back) throw new Error(`No walk between ${from} and ${to}: run scripts/build_map.py for that city`)
  return reversed(back)
}

/** To the next five minutes */
export const roundUp = (minutes: number) => Math.ceil(minutes / 5) * 5
export const minutesOf = ({ walk, ferry }: Leg) => walk + (ferry && ferry + FERRY_WAIT)
const minutesHome = (id: string, { hotel }: Day) => (hotel ? minutesOf(fromHotel(hotel, id)) : 0)

/** The walk back to the hotel after the last stop */
export const wayBack = (stops: Stop[], { hotel }: Day) =>
  hotel && stops.length ? legBetween(stops.at(-1)!.place.id, HOTEL, hotel) : undefined

/** Where and when a day continues from. Without a hotel, it starts at the first stop. */
export type Origin = { id?: string; leave: number }
export const startOf = ({ start, hotel }: Day): Origin => ({ id: hotel && HOTEL, leave: start })

/** Cost is in "minutes of annoyance": walking, waiting and badly timed meals. */
function nextStop(before: Stop[], id: string, day: Day, origin: Origin): Stop {
  const place = byId.get(id)!
  const previous = before.at(-1)
  const last = previous ? { id: previous.place.id, leave: previous.leave } : origin
  const leg = last.id && last.id !== id ? legBetween(last.id, id, day.hotel) : undefined
  const minutes = leg ? minutesOf(leg) : 0
  const ready = roundUp(last.leave + minutes)
  const hours = hoursOn(place, day.weekday)
  const arrive = hours ? Math.max(ready, hours[0] * 60) : ready
  const leave = arrive + place.stay
  let cost = minutes + (arrive - ready) / 2 + Math.max(0, leave - DAY_END) * 2
  // Longer than they like to walk: possible, but only if it saves a lot elsewhere
  if (leg) cost += Math.max(0, leg.walk - day.walk) * 2
  if (place.meal) {
    const [from, to] = MEAL_TIMES[place.meal]
    if (arrive < from || arrive > to) cost += 40
    if (before.some((stop) => stop.place.meal === place.meal)) cost += 60
  }
  const late = day.end !== undefined && leave + minutesHome(id, day) > day.end
  return { place, arrive, leave, closed: !hours || leave > hours[1] * 60, late, leg, cost }
}

export function schedule(ids: string[], day: Day, origin = startOf(day)): Stop[] {
  const stops: Stop[] = []
  for (const id of ids) stops.push(nextStop(stops, id, day, origin))
  return stops
}

export const walkingMinutes = (stops: Stop[], day: Day) =>
  stops.reduce((sum, stop) => sum + (stop.leg?.walk ?? 0), wayBack(stops, day)?.walk ?? 0)

/** "Minutes of annoyance" for the way back to the hotel */
export const costHome = (stops: Stop[], day: Day) => (stops.length ? minutesHome(stops.at(-1)!.place.id, day) : 0)

/** The cheapest order for one day in which everything is open, or undefined if there is none. */
export function bestOrder(ids: string[], day: Day) {
  let best: { ids: string[]; cost: number } | undefined
  const visit = (stops: Stop[], rest: string[], cost: number) => {
    if (best && cost >= best.cost) return
    if (!rest.length) {
      const total = cost + costHome(stops, day)
      if (!best || total < best.cost) best = { ids: stops.map((stop) => stop.place.id), cost: total }
    }
    for (const id of rest) {
      const stop = nextStop(stops, id, day, startOf(day))
      if (!stop.closed && !stop.late && stop.leave <= LATEST) visit([...stops, stop], rest.filter((other) => other !== id), cost + stop.cost)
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
export function planDays(ids: string[], trip: Day[]): string[][] {
  // On a long trip there's nothing left for the last days, so they don't need to be tried
  const calendar = trip.slice(0, ids.length + 7)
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
  const planned = days
    .map((day, i) => [day, picks[i]] as const)
    .reverse()
    .map(([day, pick]) => {
      const today = pick[set]
      set ^= today
      return day.order[today]
    })
    .reverse()
  return trip.map((_, i) => planned[i] ?? [])
}

export type Swap = { place: Place; days: string[][]; minutes: number; fromDay?: number }

/** Places that could take over one stop, nearest first. One from another day trades places with it. */
export function swapsFor(days: string[][], day: number, stop: number, calendar: Day[]): Swap[] {
  const isOpen = (ids: string[], d: number) => schedule(ids, calendar[d]).every((s) => !s.closed && !s.late)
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
        minutes: walkingMinutes(schedule(swapped[day], calendar[day]), calendar[day]),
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
