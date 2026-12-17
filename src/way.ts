import { cityOf } from './cities/index.ts'
import { addDays, cityNow, cityTime, countDays, momentIn, clock } from './dates.ts'
import type { By, Part, Trip, Way } from './trips.ts'

// Getting from one city of a trip to the next, and what that leaves of the days on both sides.

/** Minutes to be there before it leaves and to get into town afterwards, and kilometres an hour from door to door. */
const KINDS: Record<By, { before: number; after: number; speed: number; station?: string }> = {
  train: { before: 30, after: 15, speed: 80, station: 'the station' },
  bus: { before: 30, after: 15, speed: 65, station: 'the bus station' },
  flight: { before: 180, after: 60, speed: 700, station: 'the airport' },
  car: { before: 0, after: 0, speed: 75 },
}
/** When someone leaves, if the day they change cities is all we know */
const USUAL_TIME = 14 * 60

type At = [lat: number, lon: number]
/** In a straight line over the globe */
export function kmBetween([a, b]: At, [c, d]: At) {
  const rad = Math.PI / 180
  const half = Math.sin(((c - a) * rad) / 2) ** 2 + Math.cos(a * rad) * Math.cos(c * rad) * Math.sin(((d - b) * rad) / 2) ** 2
  return 12_742 * Math.asin(Math.sqrt(half))
}

export const usualWay = (km: number): By => (km > 700 ? 'flight' : 'train')

type Time = { date: string; minutes: number }
/** Without `leave` and `arrive`, nothing is known and the days don't overlap either, so both cities keep whole days. */
export type Journey = { from: Part; to: Part; by: By; way?: Way; leave?: Time; arrive?: Time }

/** The way to the part at `index`, from the one before it */
export function journeyTo({ parts }: Pick<Trip, 'parts'>, index: number): Journey | undefined {
  const [from, to] = [parts[index - 1], parts[index]]
  if (!from || !to) return
  const [a, b] = [cityOf(from.city), cityOf(to.city)]
  const way = to.way?.from === from.id ? to.way : undefined
  const km = kmBetween(a.at, b.at)
  const by = way?.by ?? usualWay(km)
  const date = way?.early ? from.dates.end : to.dates.start
  // For a time nobody filled in. Streets and rails aren't straight
  const guess = (Math.ceil(((km * 1.2) / KINDS[by].speed) * 12) * 5 + (by === 'flight' ? 60 : 0)) * 60_000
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
  return { from, to, by, way, ...(leave && { leave: cityTime(leave, a.zone) }), ...(arrive && { arrive: cityTime(arrive, b.zone) }) }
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
    const start = there ? (arrive?.date === date ? arrive.minutes + KINDS[there.by].after : undefined) : i ? undefined : part.arrive
    const end = on ? (leave?.date === date ? leave.minutes - KINDS[on.by].before : undefined) : i < days - 1 ? undefined : part.depart
    return { ...(start !== undefined && { start }), ...(end !== undefined && { end }), ...(isAway && { away: true }) }
  })
}

const names = ({ from, to }: Journey) => [cityOf(from.city).name, cityOf(to.city).name]

/** 'Train to Trieste, 14:10' */
export const describeJourney = (journey: Journey) => {
  const [, to] = names(journey)
  if (!journey.way) return `How do you get to ${to}?`
  const { by, leaves } = journey.way
  return `${by === 'car' ? 'Drive' : by[0].toUpperCase() + by.slice(1)} to ${to}${leaves === undefined ? '' : `, ${clock(leaves)}`}`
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
    const { before, station } = KINDS[on.by]
    const start = on.leave.minutes - before
    const text =
      on.way?.leaves === undefined
        ? `The rest of the day is free to get to ${to}.`
        : station
          ? `Your ${on.by} to ${to} leaves at ${clock(on.way.leaves)}${start > 0 ? `, so go to ${station} at ${clock(start)}` : ''}.`
          : `You drive to ${to} at ${clock(on.way.leaves)}.`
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

/** Where to look up connections. They open in another app or tab, with only the cities and the day. */
export function lookUp(by: By, from: Part, to: Part, date?: string) {
  const [a, b] = [from, to].map(({ city }) => [cityOf(city).name, cityOf(city).country].join(', '))
  if (by === 'flight') return `https://www.google.com/travel/flights?${new URLSearchParams({ q: `Flights from ${a} to ${b}${date ? ` on ${date}` : ''}` })}`
  return `https://www.google.com/maps/dir/?${new URLSearchParams({ api: '1', origin: a, destination: b, travelmode: by === 'car' ? 'driving' : 'transit' })}`
}
