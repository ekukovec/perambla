import { cities, cityOf, cityWith, guideOf, isGuide, isPlace } from './cities/index.ts'
import { addDays, cityNow, cityTime, countDays, dayName, hasDates, momentIn, clock } from './dates.ts'
import { isInSeason, type City } from './places.ts'
import { MAX_KEPT, ways, type By, type Hotel, type Out, type Part, type Trip, type Way } from './trips.ts'

// Getting from one city of a trip to the next, and what that leaves of the days on both sides.

/**
 * Minutes to be there before it leaves and to get into town afterwards, and kilometres an hour from door to door.
 * `verb` and `trip` are for the words on the screens.
 */
type Kind = { before: number; after: number; speed: number; station?: string; verb: string; trip: string }
const KINDS: Record<By, Kind> = {
  train: { before: 30, after: 15, speed: 80, station: 'the station', verb: 'Train', trip: 'the train' },
  bus: { before: 30, after: 15, speed: 65, station: 'the bus station', verb: 'Bus', trip: 'the bus' },
  flight: { before: 180, after: 60, speed: 700, station: 'the airport', verb: 'Flight', trip: 'the flight' },
  car: { before: 0, after: 0, speed: 75, verb: 'Drive', trip: 'the drive' },
  // The planner's 75 metres a minute
  walk: { before: 0, after: 0, speed: 4.5, verb: 'Walk', trip: 'the walk' },
  bike: { before: 0, after: 0, speed: 15, verb: 'Cycle', trip: 'the ride' },
  // ponytail: an estimate for a small boat that stops on the way, as the coast boat's times aren't published. Use those once they are
  boat: { before: 15, after: 5, speed: 15, station: 'the pier', verb: 'Boat', trip: 'the boat' },
}
/** Kilometres. Closer than this, a journey is a short hop */
export const HOP = 30
/** A local bus stops often and doesn't wait long */
const LOCAL_BUS: Kind = { ...KINDS.bus, before: 10, after: 5, speed: 30 }
const kindOf = (by: By, km: number) => (by === 'bus' && km < HOP ? LOCAL_BUS : KINDS[by])
/** The usual way first, then the others that make sense this far, and the one they chose before in any case */
export function waysFor(km: number, usual: By, saved?: By): By[] {
  const isSensible = (by: By) => !(by === 'walk' && km >= 15) && !(by === 'bike' && km >= 30) && !(by === 'flight' && km < 100)
  return [usual, ...ways.filter((by) => by !== usual && (by === saved || isSensible(by)))]
}

/** Whether it takes a ticket */
export const isTicketed = (by: By) => !!KINDS[by].station

/** When someone leaves, if the day they change cities is all we know */
const USUAL_TIME = 14 * 60

type At = [lat: number, lon: number]
/** In a straight line over the globe */
export function kmBetween([a, b]: At, [c, d]: At) {
  const rad = Math.PI / 180
  const half = Math.sin(((c - a) * rad) / 2) ** 2 + Math.cos(a * rad) * Math.cos(c * rad) * Math.sin(((d - b) * rad) / 2) ** 2
  return 12_742 * Math.asin(Math.sqrt(half))
}

export const usualWay = (km: number): By => (km < HOP ? 'bus' : km > 700 ? 'flight' : 'train')

/** Minutes from door to door: the published ones for a bus between two guides, or else a guess. Streets and rails aren't straight */
export function minutesBy(by: By, a: City, b: City) {
  const published = by === 'bus' ? guideOf(a.id)?.stop?.bus?.[b.id] : undefined
  if (published) return published
  const km = kmBetween(a.at, b.at)
  return Math.ceil(((km * 1.2) / kindOf(by, km).speed) * 12) * 5 + (by === 'flight' ? 60 : 0)
}

/** The usual way between two cities, and how long it takes. Every screen uses this, so that they show the same number */
export function hop(from: string, to: string) {
  const [a, b] = [cityOf(from), cityOf(to)]
  const km = kmBetween(a.at, b.at)
  const by = usualWay(km)
  return { by, minutes: minutesBy(by, a, b), after: kindOf(by, km).after }
}

type Time = { date: string; minutes: number }
/** Without `leave` and `arrive`, nothing is known and the days don't overlap either, so both cities keep whole days. */
export type Journey = { from: Part; to: Part; by: By; km: number; way?: Way; leave?: Time; arrive?: Time }

/** The way to the part at `index`, from the one before it */
export function journeyTo({ parts }: Pick<Trip, 'parts'>, index: number): Journey | undefined {
  const [from, to] = [parts[index - 1], parts[index]]
  if (!from || !to) return
  const [a, b] = [cityOf(from.city), cityOf(to.city)]
  const way = to.way?.from === from.id ? to.way : undefined
  const km = kmBetween(a.at, b.at)
  const by = way?.by ?? usualWay(km)
  const date = way?.early ? from.dates.end : to.dates.start
  // For a time nobody filled in
  const guess = minutesBy(by, a, b) * 60_000
  const isSharedDay = from.dates.end >= to.dates.start
  let [leave, arrive]: (Date | undefined)[] = []
  if (way?.leaves !== undefined || (isSharedDay && way?.arrives === undefined)) {
    leave = momentIn(date, way?.leaves ?? USUAL_TIME, a.zone)
    // The first time the other city's clock shows it, so that a night train arrives the next morning
    const arrives = way?.arrives
    arrive =
      arrives === undefined
        ? new Date(leave.getTime() + guess)
        : [-1, 0, 1, 2].map((days) => momentIn(addDays(date, days), arrives, b.zone)).find((moment) => moment > leave!)
  } else if (way?.arrives !== undefined) {
    arrive = momentIn(date, way.arrives, b.zone)
    leave = new Date(arrive.getTime() - guess)
  }
  return { from, to, by, km, way, ...(leave && { leave: cityTime(leave, a.zone) }), ...(arrive && { arrive: cityTime(arrive, b.zone) }) }
}

/** What the way there and the way on leave of one day, in minutes after midnight. On an `away` day they're not in the city. */
export type Limit = { start?: number; end?: number; away?: true }

export function limitsOf(trip: Trip, part: Part): Limit[] {
  const index = trip.parts.findIndex(({ id }) => id === part.id)
  const [there, on] = [journeyTo(trip, index), journeyTo(trip, index + 1)]
  const [arrive, leave] = [there?.arrive, on?.leave]
  const days = countDays(part.dates)
  return Array.from({ length: days }, (_, i): Limit => {
    const date = addDays(part.dates.start, i)
    const isAway = (arrive && date < arrive.date) || (leave && date > leave.date)
    const start = there ? (arrive?.date === date ? arrive.minutes + kindOf(there.by, there.km).after : undefined) : i ? undefined : part.arrive
    const end = on ? (leave?.date === date ? leave.minutes - kindOf(on.by, on.km).before : undefined) : i < days - 1 ? undefined : part.depart
    return { ...(start !== undefined && { start }), ...(end !== undefined && { end }), ...(isAway && { away: true }) }
  })
}

/** The other guides closer than a short hop, nearest first. Only from a guide, as a day out is between two of ours */
export function nearbyGuides(id: string) {
  if (!isGuide(id)) return []
  const { at } = cityOf(id)
  return cities
    .filter((city) => city.id !== id && kmBetween(at, city.at) < HOP)
    .toSorted((a, b) => kmBetween(at, a.at) - kmBetween(at, b.at))
}

/** Where a day out in a town starts and ends: where the bus arrives, or else its centre */
export function stopOf(id: string): Hotel {
  const { name, at } = guideOf(id)?.stop ?? { name: 'the centre', at: cityOf(id).at }
  return { name, at }
}

/**
 * The days out that still fit, without deleting the others: on a day of the stay without a journey or a time to
 * arrive or leave, to a guide that is still close enough.
 */
export function daysOut(trip: Trip, part: Part): Out[] {
  if (!part.out) return []
  const limits = limitsOf(trip, part)
  const near = nearbyGuides(part.city).map(({ id }) => id)
  return part.out.filter(({ day, city }) => limits[day] && !Object.keys(limits[day]).length && near.includes(city))
}

/** The days a day out could go on: no journey, no time to arrive or leave, and no day out in another town */
export function freeDays(trip: Trip, part: Part, city: string) {
  const taken = daysOut(trip, part).filter((out) => out.city !== city)
  const why: string[] = []
  // The same, short, for the day's button: 'Fri 9, day out in Koper'
  const short: Record<number, string> = {}
  const free = limitsOf(trip, part).flatMap(({ start, end, away }, i) => {
    const [day, other] = [dayName(part.dates, i), taken.find((out) => out.day === i)]
    const reason = away ? `You’re on the way on ${day}.` : start !== undefined ? `You arrive on ${day}.` : end !== undefined ? `You leave on ${day}.` : other && `${day} is a day out in ${cityOf(other.city).name}.`
    if (!reason) return [i]
    why.push(reason)
    short[i] = away ? 'you’re on the way' : start !== undefined ? 'you arrive' : end !== undefined ? 'you leave' : `day out in ${cityOf(other!.city).name}`
    return []
  })
  // `why` says why the other days can't be one
  return { free, why: why.join(' '), short }
}

/** Kept places that aren't shown or planned: those of a town nearby whose day out doesn't fit now */
export function waiting(trip: Trip, part: Part) {
  const towns = [part.city, ...daysOut(trip, part).map(({ city }) => city)]
  return part.kept.filter((id) => isPlace(id) && !towns.includes(cityWith(id).id))
}

/** With a day out, and the first places of that town's guide kept, as many as a day has stops, so the day is never empty */
export function addDayOut(part: Part, out: Out, stops: number): Pick<Part, 'out' | 'kept'> {
  const month = hasDates(part.dates) ? Number(addDays(part.dates.start, out.day).slice(5, 7)) : undefined
  const first = guideOf(out.city)!.places.filter((place) => isInSeason(place, month)).slice(0, stops)
  const added = first.map(({ id }) => id).filter((id) => !part.kept.includes(id))
  return {
    out: [...(part.out ?? []).filter(({ day, city }) => day !== out.day && city !== out.city), out],
    kept: [...part.kept, ...added].slice(0, MAX_KEPT),
  }
}

/** Without the day out in a town, and without what was kept there */
export function takeOutDay(part: Part, city: string): Pick<Part, 'out' | 'kept' | 'added'> {
  const isThere = (id: string) => isPlace(id) && cityWith(id).id === city
  // Stops of their own on that day go too
  return { out: (part.out ?? []).filter((out) => out.city !== city), kept: part.kept.filter((id) => !isThere(id)), added: part.added?.filter(({ id }) => !isThere(id)) }
}

const names = ({ from, to }: Journey) => [cityOf(from.city).name, cityOf(to.city).name]

/** 'Train to Trieste, 14:10' */
export const describeJourney = (journey: Journey) => {
  const [, to] = names(journey)
  if (!journey.way) return `How do you get to ${to}?`
  const { by, leaves } = journey.way
  return `${KINDS[by].verb} to ${to}${leaves === undefined ? '' : `, ${clock(leaves)}`}`
}

/** What to know about the way on a day in one of its two cities. `isOpen` asks for the times that are missing. */
export function notesFor(trip: Trip, part: Part, date: string): { text: string; isOpen?: true; to: string }[] {
  const index = trip.parts.findIndex(({ id }) => id === part.id)
  const [there, on] = [journeyTo(trip, index), journeyTo(trip, index + 1)]
  const notes: ReturnType<typeof notesFor> = []
  if (there?.arrive?.date === date) {
    const text = there.way?.arrives === undefined ? `You arrive from ${names(there)[0]} during the day.` : `You arrive from ${names(there)[0]} at ${clock(there.way.arrives)}.`
    notes.push({ text, to: there.to.id, ...(there.way?.arrives === undefined && { isOpen: true }) })
  } else if (!there && part.arrive !== undefined && date === part.dates.start) notes.push({ text: `You’re in the city from ${clock(part.arrive)}.`, to: part.id })
  if (on?.leave?.date === date) {
    const [, to] = names(on)
    const { before, station, verb } = kindOf(on.by, on.km)
    const start = on.leave.minutes - before
    const text =
      on.way?.leaves === undefined
        ? `The rest of the day is free to get to ${to}.`
        : station
          ? `Your ${on.by} to ${to} leaves at ${clock(on.way.leaves)}${start > 0 ? `, so go to ${station} at ${clock(start)}` : ''}.`
          : `You ${verb.toLowerCase()} to ${to} at ${clock(on.way.leaves)}.`
    notes.push({ text, to: on.to.id, ...(on.way?.leaves === undefined && { isOpen: true }) })
  } else if (!on && part.depart !== undefined && date === part.dates.end) notes.push({ text: `You leave the city at ${clock(part.depart)}.`, to: part.id })
  return notes
}

/** Where someone on this trip is now, if that's one of its cities and there's something to see */
export function partNow(trip: Trip): Part | undefined {
  return trip.parts.findLast((part, i) => {
    const { date, minutes } = cityNow(cityOf(part.city).zone)
    const { arrive } = journeyTo(trip, i) ?? {}
    const isOnTheWay = arrive && (date < arrive.date || (date === arrive.date && minutes < arrive.minutes))
    return part.kept.length > 0 && part.dates.start <= date && date <= part.dates.end && !isOnTheWay
  })
}

const MODES: Partial<Record<By, string>> = { car: 'driving', walk: 'walking', bike: 'bicycling' }

/** The way there or back as a word: 'the bus' */
export const tripWord = (by: By) => KINDS[by].trip

/** Where to look up connections. They open in another app or tab, with only the cities and the day. */
export function lookUp(by: By, from: Pick<Part, 'city'>, to: Pick<Part, 'city'>, date?: string) {
  const [a, b] = [from, to].map(({ city }) => [cityOf(city).name, cityOf(city).country].join(', '))
  if (by === 'flight') return `https://www.google.com/travel/flights?${new URLSearchParams({ q: `Flights from ${a} to ${b}${date ? ` on ${date}` : ''}` })}`
  return `https://www.google.com/maps/dir/?${new URLSearchParams({ api: '1', origin: a, destination: b, travelmode: MODES[by] ?? 'transit' })}`
}
