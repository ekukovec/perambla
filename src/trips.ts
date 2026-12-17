import { isDates, type Dates } from './dates.ts'

export type Point = [x: number, y: number]
/** A walk: minutes on foot and by harbour bus, the main streets, and its line on the city's map. */
export type Leg = { walk: number; ferry: number; streets: string[]; path: Point[] }

/**
 * Where someone sleeps, with the walk from there to each place.
 * ponytail: the walks are kept as lines on the city's map. If build_map.py ever gets new bounds, fetch them again.
 */
export type Hotel = { name: string; at: [lat: number, lon: number]; walks: Record<string, Leg> }

/** A plan changed by hand. It only counts while the dates and kept places it was made `for` stay the same. */
export type Edited = { for: string; days: string[][] }

/**
 * What has been done today. `at` is when the last stop was finished, in minutes after midnight, and `from` is
 * where that was if it's no longer part of the day.
 */
export type Progress = { date: string; done: string[]; at: number; from?: string }

export type Trip = {
  id: string
  city: string
  dates: Dates
  kept: string[]
  hotel?: Hotel
  /** When they reach the city on the first day and leave it on the last, in minutes after midnight */
  arrive?: number
  depart?: number
  plan: Edited | null
  progress: Progress | null
  dismissed: string[]
  /** When it last changed, in milliseconds. The newest version wins. */
  updated: number
  deleted?: boolean
  /** Not on the server yet */
  dirty?: boolean
}

export const MAX_TRIPS = 200

const isId = (value: unknown): value is string => typeof value === 'string' && /^[a-z0-9-]{1,60}$/.test(value)
const isList = <T>(value: unknown, isItem: (item: unknown) => item is T, max: number): value is T[] =>
  Array.isArray(value) && value.length <= max && value.every(isItem)
const isIds = (value: unknown) => isList(value, isId, 100)
const isText = (value: unknown): value is string => typeof value === 'string' && value.length <= 4000
const isDate = (value: unknown) => typeof value === 'string' && /^\d{4}-\d\d-\d\d$/.test(value)

const isNumber = (value: unknown, max: number): value is number => Number.isFinite(value) && Math.abs(value as number) <= max
const isTime = (value: unknown) => value === undefined || (Number.isInteger(value) && isNumber(value, 1439) && value >= 0)
const isPoint = (value: unknown): value is Point => Array.isArray(value) && value.length === 2 && value.every((n) => isNumber(n, 1e6))
const isShort = (value: unknown): value is string => typeof value === 'string' && value.length <= 200

function readHotel({ name, at, walks }: Hotel): Hotel | undefined {
  if (!isShort(name) || !name || !isPoint(at) || typeof walks !== 'object' || !walks) return
  const legs = Object.entries(walks)
  const isLeg = ([id, leg]: [string, Leg]) =>
    isId(id) && isNumber(leg?.walk, 1440) && isNumber(leg.ferry, 1440) && isList(leg.streets, isShort, 3) && isList(leg.path, isPoint, 500)
  if (legs.length > 100 || !legs.every(isLeg)) return
  return { name, at, walks: Object.fromEntries(legs.map(([id, { walk, ferry, streets, path }]) => [id, { walk, ferry, streets, path }])) }
}

/** A clean copy of a trip from storage or from the network, or undefined if it isn't one. */
export function readTrip(value: unknown): Trip | undefined {
  const trip = (value ?? {}) as Trip
  const { id, city, dates, kept, arrive, depart, plan, progress, dismissed, updated, deleted, dirty } = trip
  const hotel = trip.hotel && readHotel(trip.hotel)
  const isValid =
    isId(id) &&
    isId(city) &&
    isDate(dates?.start) &&
    isDate(dates.end) &&
    isDates(dates) &&
    isIds(kept) &&
    !trip.hotel === !hotel &&
    isTime(arrive) &&
    isTime(depart) &&
    (plan === null || (isText(plan?.for) && isList(plan.days, isIds, 7))) &&
    (progress === null ||
      (isDate(progress?.date) &&
        isIds(progress.done) &&
        Number.isFinite(progress.at) &&
        (progress.from === undefined || isId(progress.from)))) &&
    isList(dismissed, isText, 100) &&
    Number.isFinite(updated)
  if (!isValid) return
  return {
    id,
    city,
    dates: { start: dates.start, end: dates.end },
    kept,
    ...(hotel && { hotel }),
    ...(arrive !== undefined && { arrive }),
    ...(depart !== undefined && { depart }),
    plan: plan && { for: plan.for, days: plan.days },
    progress: progress && { date: progress.date, done: progress.done, at: progress.at, from: progress.from },
    dismissed,
    updated,
    ...(deleted === true && { deleted }),
    ...(dirty === true && { dirty }),
  }
}

/**
 * After a sync the server has the newest version of everything, except trips that changed here in the meantime.
 * ponytail: the newest version of a whole trip wins. Merge by field once several people can change the same trip.
 */
export function mergeTrips(local: Trip[], sent: Trip[], server: Trip[]): Trip[] {
  const isKnown = (trip: Trip) => server.some((other) => other.id === trip.id)
  const waiting = local.filter((trip) => trip.dirty && !(sent.includes(trip) && isKnown(trip)))
  return [...server.filter((trip) => !waiting.some((other) => other.id === trip.id)), ...waiting]
}
