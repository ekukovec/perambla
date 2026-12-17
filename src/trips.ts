import { MAX_DAYS, countDays, isDates, type Dates } from './dates.ts'
import { kinds, type Added, type Town } from './places.ts'
import { isTravel, paces, type Pace, type People, type Travel } from './travel.ts'

export type Point = [x: number, y: number]
/** A walk: minutes on foot and by harbour bus, the main streets, and its line on the city's map. */
export type Leg = { walk: number; ferry: number; streets: string[]; path: Point[] }

/** Where someone sleeps */
export type Hotel = { name: string; at: [lat: number, lon: number] }

/** A plan changed by hand. It only counts while the dates and kept places it was made `for` stay the same. */
export type Edited = { for: string; days: string[][] }

/** What a plan is made `for` */
export const madeFor = (dates: Dates, kept: string[]) => [dates.start, countDays(dates), ...[...kept].sort()].join(' ')

/** New dates for a trip. Days arranged by hand stay as they are, as long as there are as many. */
export function moveDates({ dates: old, kept, plan }: Trip, dates: Dates): Partial<Trip> {
  const stays = plan?.for === madeFor(old, kept) && countDays(old) === countDays(dates)
  return { dates, ...(stays && { plan: { ...plan, for: madeFor(dates, kept) } }) }
}

/** A plan that its maker put online. It's a copy, so later changes to the trip don't show until it's published again. */
export type Published = {
  id: string
  city: string
  /** The maker's first name */
  name: string
  intro: string
  days: string[][]
  status: 'waiting' | 'live' | 'refused'
  updated: number
}
export const MAX_INTRO = 300

/**
 * What has been done today. `at` is when the last stop was finished, in minutes after midnight, and `from` is
 * where that was if it's no longer part of the day.
 */
export type Progress = { date: string; done: string[]; at: number; from?: string }

/**
 * The people on a trip that is planned together, the one who made it first. The server fills this in.
 * `travel` is there on someone else's trip, so that everyone gets the same plan. Only the maker sees `invite`.
 */
export type Group = { people: { id: string; name: string }[]; travel?: Travel; invite?: string }

export type Trip = {
  id: string
  city: string
  /** What the city is, when there's no guide for it */
  town?: Town
  dates: Dates
  kept: string[]
  /** The places on this trip that aren't in a guide */
  added?: Added[]
  people?: People
  /** Without one, it's as many stops a day as the maker usually likes */
  pace?: Pace
  hotel?: Hotel
  /** When they reach the city on the first day and leave it on the last, in minutes after midnight */
  arrive?: number
  depart?: number
  plan: Edited | null
  progress: Progress | null
  dismissed: string[]
  /** When it last changed, in milliseconds. 0 for a trip nobody has changed yet. */
  updated: number
  deleted?: boolean
  /** Not on the server yet */
  dirty?: boolean
  /** The server's version from before the changes made here. A trip the server has never seen has none. */
  base?: Trip
  group?: Group
}

export const MAX_TRIPS = 200
export const MAX_PEOPLE = 20
/** Places a trip remembers. More than anyone can keep, so there's always one to drop. */
const MAX_ADDED = 150
/** Trips in one sync. More could reach the limit on database queries, so the rest goes in the next one. */
export const MAX_SENT = 10

const isId = (value: unknown): value is string => typeof value === 'string' && /^[a-z0-9-]{1,60}$/.test(value)
const isList = <T>(value: unknown, isItem: (item: unknown) => item is T, max: number): value is T[] =>
  Array.isArray(value) && value.length <= max && value.every(isItem)
/** The most places a trip can have */
export const MAX_KEPT = 100
export const isIds = (value: unknown) => isList(value, isId, MAX_KEPT)
const isText = (value: unknown): value is string => typeof value === 'string' && value.length <= 4000
const isDate = (value: unknown) => typeof value === 'string' && /^\d{4}-\d\d-\d\d$/.test(value)

const isNumber = (value: unknown, max: number): value is number => Number.isFinite(value) && Math.abs(value as number) <= max
const isTime = (value: unknown) => value === undefined || (Number.isInteger(value) && isNumber(value, 1439) && value >= 0)
const isCount = (value: unknown, min: number) => Number.isInteger(value) && isNumber(value, MAX_PEOPLE) && value >= min
const isPoint = (value: unknown): value is Point => Array.isArray(value) && value.length === 2 && value.every((n) => isNumber(n, 1e6))
const isShort = (value: unknown): value is string => typeof value === 'string' && value.length <= 200
const isName = (value: unknown): value is string => isShort(value) && value.trim() !== ''
const isSpot = (value: unknown): value is [number, number] => isPoint(value) && Math.abs(value[0]) <= 85 && Math.abs(value[1]) <= 180

const readHotel = ({ name, at }: Hotel): Hotel | undefined => (isName(name) && isSpot(at) ? { name, at } : undefined)

function isZone(value: unknown) {
  try {
    return isName(value) && !!new Intl.DateTimeFormat('en', { timeZone: value })
  } catch {
    return false
  }
}

export function readTown({ name, country, at, zone, big }: Town): Town | undefined {
  if (!isName(name) || !isShort(country) || !isSpot(at) || !isZone(zone)) return
  return { name, country, at, zone, ...(big === true && { big }) }
}

const MEALS = ['breakfast', 'lunch', 'drinks']

function readAdded(value: unknown): Added | undefined {
  const { id, name, kind, at, why, stay, outdoor, meal, open } = (value ?? {}) as Added
  const isValid =
    isId(id) && isName(name) && kinds.includes(kind) && isSpot(at) && typeof why === 'string' && why.length <= 500 &&
    Number.isInteger(stay) && stay >= 5 && stay <= 600 && (meal === undefined || MEALS.includes(meal)) && (open === undefined || isShort(open))
  if (!isValid) return
  return { id, name, kind, at, why, stay, ...(outdoor === true && { outdoor }), ...(meal && { meal }), ...(open && { open }) }
}

function readGroup({ people, travel, invite }: Group): Group | undefined {
  const isPerson = (value: unknown): value is Group['people'][number] => {
    const { id, name } = (value ?? {}) as Group['people'][number]
    return isShort(id) && isShort(name)
  }
  if (!isList(people, isPerson, MAX_PEOPLE) || !people.length) return
  return {
    people: people.map(({ id, name }) => ({ id, name })),
    ...(isTravel(travel) && { travel }),
    ...(isShort(invite) && { invite }),
  }
}

/** A clean copy of a trip from storage or from the network, or undefined if it isn't one. */
export function readTrip(value: unknown): Trip | undefined {
  const trip = (value ?? {}) as Trip
  const { id, city, dates, kept, people, pace, arrive, depart, plan, progress, dismissed, updated, deleted, dirty } = trip
  const hotel = trip.hotel && readHotel(trip.hotel)
  const town = trip.town && readTown(trip.town)
  const added = trip.added && Array.isArray(trip.added) ? trip.added.slice(0, MAX_ADDED).flatMap((place) => readAdded(place) ?? []) : []
  const base = trip.base && readTrip(plain(trip.base))
  const group = trip.group && readGroup(trip.group)
  const isValid =
    isId(id) &&
    isId(city) &&
    isDate(dates?.start) &&
    isDate(dates.end) &&
    isDates(dates) &&
    isIds(kept) &&
    !trip.hotel === !hotel &&
    !trip.town === !town &&
    (people === undefined || (isCount(people?.adults, 1) && isCount(people.children, 0))) &&
    (pace === undefined || Object.hasOwn(paces, pace)) &&
    isTime(arrive) &&
    isTime(depart) &&
    (plan === null || (isText(plan?.for) && isList(plan.days, isIds, MAX_DAYS))) &&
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
    ...(town && { town }),
    dates: { start: dates.start, end: dates.end },
    kept,
    ...(added.length > 0 && { added }),
    ...(people && { people: { adults: people.adults, children: people.children } }),
    ...(pace && { pace }),
    ...(hotel && { hotel }),
    ...(arrive !== undefined && { arrive }),
    ...(depart !== undefined && { depart }),
    plan: plan && { for: plan.for, days: plan.days },
    progress: progress && { date: progress.date, done: progress.done, at: progress.at, from: progress.from },
    dismissed,
    updated,
    ...(deleted === true && { deleted }),
    ...(dirty === true && { dirty }),
    ...(base && { base }),
    ...(group && { group }),
  }
}

/** Only what belongs to the trip itself */
export function plain(trip: Trip): Trip {
  const copy = { ...trip }
  delete copy.dirty
  delete copy.base
  delete copy.group
  return copy
}

export const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)

/** The oldest places that nobody keeps make room for new ones */
export const withoutUnused = (added: Added[], kept: string[]) => {
  let extra = added.length - MAX_ADDED
  return added.filter(({ id }) => extra <= 0 || kept.includes(id) || !extra--)
}

/** Adds and removes in `theirs` whatever was added and removed here. */
function mergeList(base: string[], mine: string[], theirs: string[]) {
  const added = mine.filter((item) => !base.includes(item) && !theirs.includes(item))
  return [...theirs.filter((item) => mine.includes(item) || !base.includes(item)), ...added].slice(-MAX_KEPT)
}

/**
 * Two versions of a trip, both made from `base`. Places are merged one by one. For the rest, what changed here wins
 * over what changed there, and what didn't change here gives way.
 */
export function mergeTrip(base: Trip | undefined, mine: Trip, theirs: Trip): Trip {
  if (theirs.deleted) return plain(theirs)
  if (mine.deleted || !base) return plain(mine)
  const merged = { ...plain(theirs), updated: Math.max(mine.updated, theirs.updated) }
  const take = <K extends keyof Trip>(key: K) => {
    if (!same(mine[key], base[key])) merged[key] = mine[key]
  }
  for (const key of ['dates', 'people', 'pace', 'hotel', 'arrive', 'depart', 'plan', 'progress'] as const) take(key)
  merged.kept = mergeList(base.kept, mine.kept, theirs.kept)
  // Nothing is ever taken out here, so that a place someone keeps always has its name
  const added = [...(theirs.added ?? []), ...(mine.added ?? []).filter(({ id }) => !theirs.added?.some((other) => other.id === id))]
  if (added.length) merged.added = withoutUnused(added, merged.kept)
  merged.dismissed = mergeList(base.dismissed, mine.dismissed, theirs.dismissed)
  return merged
}

/** `next`, with the parts that didn't change taken from `old`, so that the days aren't planned again for nothing. */
const reuse = (old: Trip, next: Trip) =>
  Object.fromEntries(Object.entries(next).map(([key, value]) => [key, same(old[key as keyof Trip], value) ? old[key as keyof Trip] : value])) as Trip

/**
 * After a sync: the server's trips, plus what isn't saved there yet. `saved` are the trips as they were sent, as far
 * as the server took them. A trip that was on the server and no longer is, was deleted or is no longer shared.
 */
export function mergeTrips(local: Trip[], saved: Trip[], server: Trip[]): Trip[] {
  const merged = local.flatMap((trip) => {
    const theirs = server.find((other) => other.id === trip.id)
    const sent = saved.find((other) => other.id === trip.id)
    if (!theirs) return trip.dirty && !trip.base && !sent ? [trip] : []
    if (!trip.dirty || sent === trip || theirs.deleted) return [reuse(trip, theirs)]
    const { group } = theirs
    const next = { ...mergeTrip(sent ?? trip.base, trip, theirs), dirty: true, base: plain(theirs), ...(group && { group }) }
    return [reuse(trip, next)]
  })
  return [...merged, ...server.filter((trip) => !local.some((other) => other.id === trip.id))]
}
