import { MAX_DAYS, countDays, hasDates, isDates, type Dates } from './dates.ts'
import { kinds, type Added, type Town } from './places.ts'
import { isTravel, paces, type Pace, type People, type Travel } from './travel.ts'

export type Point = [x: number, y: number]
/** A walk: minutes on foot and by harbour bus, the main streets, and its line on the city's map. */
export type Leg = { walk: number; ferry: number; streets: string[]; path: Point[] }

/** Where someone sleeps */
export type Hotel = { name: string; at: [lat: number, lon: number] }

/**
 * A plan changed by hand. `for` says which dates and kept places it was made for, so that plan.ts can tell what came
 * or went since.
 */
export type Edited = { for: string; days: string[][] }

/** What a plan is made `for` */
export const madeFor = (dates: Dates, kept: string[]) => [dates.start, countDays(dates), ...[...kept].sort()].join(' ')

/** What someone decided about one stop: when to be there, in minutes after midnight, and something to remember */
export type Detail = { time?: number; note?: string }

/** A plan for one city that its maker put online. It's a copy, so later changes to the trip don't show until it's published again. */
export type Published = {
  id: string
  city: string
  /** The maker, and their first name */
  by: string
  name: string
  /** Only for the maker and for whoever checks it */
  photo?: string | null
  intro: string
  days: string[][]
  /** Of the text above, for the maker and whoever checks it */
  status: 'waiting' | 'live' | 'refused'
  /** The plan as it was last checked is online, whatever the status of a change to it */
  isOnline: boolean
  updated: number
}
export const MAX_INTRO = 300

/** The plan id, or its first 8 characters, from a short address such as /p/3f9a1c07. Phone keyboards capitalise, and a slash can end up behind it */
export const codeOf = (path: string) => /^\/p\/([0-9a-f]{8}(?:-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})?)\/?$/i.exec(path)?.[1].toLowerCase()

/** Someone with a plan online, and the cities of those plans */
export type Traveller = { id: string; name: string; photo: string | null; cities: string[]; isFollowed: boolean }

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

// New ones go at the end, so that what is saved keeps its meaning
export const ways = ['train', 'bus', 'flight', 'car', 'walk', 'bike', 'boat'] as const
export type By = (typeof ways)[number]
/**
 * How someone gets to a city from the one before it. It only counts while that is still the part it came `from`.
 * Times are on each city's own clock, in minutes after midnight.
 */
export type Way = {
  from: string
  by: By
  leaves?: number
  arrives?: number
  /** On the last day in the city before, instead of on the first day in this one */
  early?: true
  note?: string
}

/** A day spent in a town near this one, without a hotel there. `day` counts from 0, like the plan's days. */
export type Out = { day: number; city: string }

/** Something to remember on the trip. `by` is who wrote it, and `day` the date it's about */
export type Note = { id: string; text: string; by?: string; day?: string }
/** One line of a list */
export type Item = { id: string; list: 'pack' | 'todo'; text: string; done?: true }
/** A ticket, on the server. files.ts keeps a copy on the device */
export type Attached = { id: string; type: string }
/** `about` is what it belongs to when it was made from the trip: `hotel-` or `way-` and the id of the part */
export type Booking = { id: string; name: string; about?: string; date?: string; end?: string; time?: number; note?: string; file?: Attached }
/** Who paid and who shares it, by the ids of the people. When `settles`, it's someone paying back what they owe */
export type Cost = { id: string; name: string; cents: number; by: string; for: string[]; settles?: true }

/**
 * A photo someone took. `id` is also its file. `date` and `time` are from the camera, `time` in minutes after midnight,
 * and `shape` is its width divided by its height.
 */
export type Photo = { id: string; part: string; place?: string; date?: string; time?: number; shape: number; by?: string }

/** Everything on a trip that people add one by one */
export type Things = { notes: Note[]; items: Item[]; bookings: Booking[]; costs: Cost[]; photos: Photo[] }
export const MAX_THINGS = { notes: 100, items: 300, bookings: 100, costs: 500, photos: 300 }

/** One city of a trip, with everything that belongs there */
export type Part = {
  id: string
  city: string
  /** What the city is, when there's no guide for it */
  town?: Town
  dates: Dates
  kept: string[]
  /** The places on this trip that aren't in a guide */
  added?: Added[]
  /** By the id of the place */
  details?: Record<string, Detail>
  hotel?: Hotel
  way?: Way
  /** At most one a day, and one for each town */
  out?: Out[]
  /**
   * When they reach the first city on its first day, and leave the last one on its last, in minutes after midnight.
   * In between, `way` says that.
   */
  arrive?: number
  depart?: number
  plan: Edited | null
  progress: Progress | null
  dismissed: string[]
}

export type Trip = {
  id: string
  /** Its cities, the soonest first. There's always at least one */
  parts: Part[]
  people?: People
  /** Without one, it's as many stops a day as the maker usually likes */
  pace?: Pace
  notes?: Note[]
  items?: Item[]
  bookings?: Booking[]
  costs?: Cost[]
  photos?: Photo[]
  /** What the costs are counted in, such as DKK. Euros without one */
  currency?: string
  /** When it last changed, in milliseconds. 0 for a trip nobody has changed yet. */
  updated: number
  deleted?: boolean
  /** Not on the server yet */
  dirty?: boolean
  /** Not saved: it stays on this device until "Save trip", and goes a day after its last change */
  unsaved?: true
  /** The server's version from before the changes made here. A trip the server has never seen has none. */
  base?: Trip
  group?: Group
}

/** From the first day in the first city to the last day in the last one */
export const datesOf = ({ parts }: { parts: Pick<Part, 'dates'>[] }): Dates => ({
  start: parts[0].dates.start,
  end: parts.reduce((end, { dates }) => (dates.end > end ? dates.end : end), ''),
})

// One trip per date

/** Whether two stretches share a day. A trip can't start on the day another one ends */
export const isSharing = (a: Dates, b: Dates) => a.start <= b.end && b.start <= a.end

/** The trips that already have a day in `dates`, unsaved ones too, leaving out `except`. Trips without dates never clash. */
export function overlapping(trips: Trip[], dates: Dates, except?: string) {
  if (!hasDates(dates)) return []
  return trips.filter((trip) => !trip.deleted && trip.id !== except && hasDates(datesOf(trip)) && isSharing(dates, datesOf(trip)))
}

// Unsaved trips

const HOUR = 3_600_000
/** A day from the last change */
export const UNSAVED_FOR = 24 * HOUR
export const isExpired = (trip: Trip, now: number) => !!trip.unsaved && now - trip.updated >= UNSAVED_FOR
/** 'Deleted in 23 h', 'Deleted in 40 min', 'Deleted in a minute' */
export function timeLeft(trip: Trip, now: number) {
  const minutes = Math.ceil((trip.updated + UNSAVED_FOR - now) / 60_000)
  return `Deleted in ${minutes <= 1 ? 'a minute' : minutes < 60 ? `${minutes} min` : `${Math.round(minutes / 60)} h`}`
}

export const MAX_TRIPS = 200
export const MAX_PARTS = 20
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
  const { id, name, kind, at, why, stay, outdoor, meal, open, own, anywhere } = (value ?? {}) as Added
  const isValid =
    isId(id) && isName(name) && kinds.includes(kind) && isSpot(at) && typeof why === 'string' && why.length <= 500 &&
    Number.isInteger(stay) && stay >= 5 && stay <= 600 && (meal === undefined || MEALS.includes(meal)) && (open === undefined || isShort(open))
  if (!isValid) return
  return { id, name, kind, at, why, stay, ...(outdoor === true && { outdoor }), ...(meal && { meal }), ...(open && { open }), ...(own === true && { own }), ...(anywhere === true && { anywhere }) }
}

export const MAX_NOTE = 1000

function readDetails(value: object): Part['details'] {
  const details = Object.entries(value).flatMap(([id, detail]): [string, Detail][] => {
    const { time, note } = (detail ?? {}) as Detail
    if (!isId(id) || !isTime(time) || (note !== undefined && typeof note !== 'string')) return []
    const read = { ...(time !== undefined && { time }), ...(note && { note: note.slice(0, MAX_NOTE) }) }
    return Object.keys(read).length ? [[id, read]] : []
  })
  return details.length ? Object.fromEntries(details.slice(0, MAX_ADDED)) : undefined
}

/** The most cents someone can fill in, which is ten million euros */
export const MAX_CENTS = 1_000_000_000
const isCurrency = (value: unknown): value is string => typeof value === 'string' && /^[A-Z]{3}$/.test(value)

const readers: { [K in keyof Things]: (value: Things[K][number]) => Things[K][number] | undefined } = {
  notes: ({ id, text, by, day }) =>
    isId(id) && typeof text === 'string' && text.trim() && text.length <= MAX_NOTE
      ? { id, text, ...(isName(by) && { by }), ...(isDate(day) && { day }) }
      : undefined,
  items: ({ id, list, text, done }) =>
    isId(id) && ['pack', 'todo'].includes(list) && isName(text) ? { id, list, text, ...(done === true && { done }) } : undefined,
  bookings: ({ id, name, about, date, end, time, note, file }) =>
    isId(id) && isName(name)
      ? {
          id,
          name,
          ...(isName(about) && { about }),
          ...(isDate(date) && { date }),
          ...(isDate(end) && { end }),
          ...(time !== undefined && isTime(time) && { time }),
          ...(isName(note) && { note }),
          ...(isId(file?.id) && isShort(file.type) && { file: { id: file.id, type: file.type } }),
        }
      : undefined,
  costs: ({ id, name, cents, by, for: sharers, settles }) =>
    isId(id) && isName(name) && Number.isInteger(cents) && cents > 0 && cents <= MAX_CENTS && isName(by) && isList(sharers, isName, MAX_PEOPLE) && sharers.length
      ? { id, name, cents, by, for: [...new Set(sharers)], ...(settles === true && { settles }) }
      : undefined,
  photos: ({ id, part, place, date, time, shape, by }) =>
    isId(id) && isId(part) && isNumber(shape, 10) && shape >= 0.1
      ? { id, part, ...(isId(place) && { place }), ...(isDate(date) && { date }), ...(time !== undefined && isTime(time) && { time }), shape, ...(isName(by) && { by }) }
      : undefined,
}
const things = Object.keys(readers) as (keyof Things)[]

/** Broken ones are left out */
function readThings(trip: Partial<Record<keyof Things, unknown>>): Partial<Things> {
  const read = things.flatMap((key) => {
    const list = trip[key]
    const clean = Array.isArray(list) ? list.flatMap((value) => readers[key]((value ?? {}) as never) ?? []) : []
    return clean.length ? [[key, clean.slice(0, MAX_THINGS[key])]] : []
  })
  return Object.fromEntries(read)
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

export function readWay({ from, by, leaves, arrives, early, note }: Way): Way | undefined {
  const isValid = isId(from) && ways.includes(by) && isTime(leaves) && isTime(arrives) && (note === undefined || isShort(note))
  if (!isValid) return
  return {
    from,
    by,
    ...(leaves !== undefined && { leaves }),
    ...(arrives !== undefined && { arrives }),
    ...(early === true && { early }),
    ...(note && { note }),
  }
}

/** Broken ones and a second one on the same day or for the same town are left out, one by one */
function readOut(list: unknown[]): Out[] {
  const read: Out[] = []
  for (const value of list.slice(0, MAX_DAYS)) {
    const { day, city } = (value ?? {}) as Out
    const isValid = Number.isInteger(day) && day >= 0 && day < MAX_DAYS && isId(city)
    if (isValid && !read.some((other) => other.day === day || other.city === city)) read.push({ day, city })
  }
  return read
}

function readPart(value: unknown): Part | undefined {
  const part = (value ?? {}) as Part
  const { id, city, dates, kept, arrive, depart, plan, progress, dismissed } = part
  const hotel = part.hotel && readHotel(part.hotel)
  // A way this version doesn't know, such as one added later, is left out rather than the whole trip
  const way = part.way && readWay(part.way)
  const town = part.town && readTown(part.town)
  const out = Array.isArray(part.out) ? readOut(part.out) : []
  const added = Array.isArray(part.added) ? part.added.slice(0, MAX_ADDED).flatMap((place) => readAdded(place) ?? []) : []
  const details = typeof part.details === 'object' && part.details ? readDetails(part.details) : undefined
  const isValid =
    isId(id) &&
    isId(city) &&
    isDate(dates?.start) &&
    isDate(dates.end) &&
    isDates(dates) &&
    isIds(kept) &&
    !part.hotel === !hotel &&
    !part.town === !town &&
    isTime(arrive) &&
    isTime(depart) &&
    (plan === null || (isText(plan?.for) && isList(plan.days, isIds, MAX_DAYS))) &&
    (progress === null ||
      (isDate(progress?.date) &&
        isIds(progress.done) &&
        Number.isFinite(progress.at) &&
        (progress.from === undefined || isId(progress.from)))) &&
    isList(dismissed, isText, 100)
  if (!isValid) return
  return {
    id,
    city,
    ...(town && { town }),
    dates: { start: dates.start, end: dates.end },
    kept,
    ...(added.length > 0 && { added }),
    ...(details && { details }),
    ...(hotel && { hotel }),
    ...(way && { way }),
    ...(out.length > 0 && { out }),
    ...(arrive !== undefined && { arrive }),
    ...(depart !== undefined && { depart }),
    plan: plan && { for: plan.for, days: plan.days },
    progress: progress && { date: progress.date, done: progress.done, at: progress.at, from: progress.from },
    dismissed,
  }
}

/** A clean copy of a trip from storage or from the network, or undefined if it isn't one. */
export function readTrip(value: unknown): Trip | undefined {
  const trip = (value ?? {}) as Trip
  const { id, people, pace, updated, deleted, dirty } = trip
  // Trips used to have one city, without `parts`
  const parts = (Array.isArray(trip.parts) ? trip.parts : [trip]).map(readPart).filter((part) => !!part)
  const base = trip.base && readTrip(plain(trip.base))
  const group = trip.group && readGroup(trip.group)
  const isValid =
    isId(id) &&
    parts.length > 0 &&
    parts.length <= MAX_PARTS &&
    (!Array.isArray(trip.parts) || parts.length === trip.parts.length) &&
    new Set(parts.map((part) => part.id)).size === parts.length &&
    (people === undefined || (isCount(people?.adults, 1) && isCount(people.children, 0))) &&
    (pace === undefined || Object.hasOwn(paces, pace)) &&
    Number.isFinite(updated)
  if (!isValid) return
  return {
    id,
    parts,
    ...(people && { people: { adults: people.adults, children: people.children } }),
    ...(pace && { pace }),
    ...readThings(trip),
    ...(isCurrency(trip.currency) && { currency: trip.currency }),
    updated,
    ...(deleted === true && { deleted }),
    ...(dirty === true && { dirty }),
    ...(trip.unsaved === true && { unsaved: true }),
    ...(base && { base }),
    ...(group && { group }),
  }
}

/** Only what belongs to the trip itself */
export function plain(trip: Trip): Trip {
  const copy = { ...trip }
  delete copy.dirty
  delete copy.unsaved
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

/** One by one. Whoever changed something still has it when someone else took it out at the same moment. */
export function mergeThings<T extends { id: string }>(base: T[] = [], mine: T[] = [], theirs: T[] = []): T[] {
  const find = (list: T[], { id }: T) => list.find((other) => other.id === id)
  const merged = theirs.flatMap((thing) => {
    const [before, here] = [find(base, thing), find(mine, thing)]
    if (!here) return before ? [] : [thing]
    return [before && same(before, here) ? thing : here]
  })
  return [...merged, ...mine.filter((thing) => !find(theirs, thing) && !same(find(base, thing), thing))]
}

/** Copies what changed here over what changed there */
function take<T>(merged: T, base: T, mine: T, keys: readonly (keyof T)[]) {
  // ponytail: two people who rearrange the same city at the same moment get the order of whoever saves last
  for (const key of keys) if (!same(mine[key], base[key])) merged[key] = mine[key]
}

function mergePart(base: Part, mine: Part, theirs: Part): Part {
  const merged = { ...theirs }
  take(merged, base, mine, ['dates', 'hotel', 'way', 'out', 'arrive', 'depart', 'plan', 'progress'])
  merged.kept = mergeList(base.kept, mine.kept, theirs.kept)
  // Nothing is ever taken out here, so that a place someone keeps always has its name
  const added = [...(theirs.added ?? []), ...(mine.added ?? []).filter(({ id }) => !theirs.added?.some((other) => other.id === id))]
  if (added.length) merged.added = withoutUnused(added, merged.kept)
  // Stop by stop. One without anything left is dropped when it's read
  const changed = Object.entries(mine.details ?? {}).filter(([id, detail]) => !same(detail, base.details?.[id]))
  const cleared = Object.keys(base.details ?? {}).filter((id) => !mine.details?.[id])
  if (changed.length || cleared.length) merged.details = { ...theirs.details, ...Object.fromEntries([...cleared.map((id) => [id, {}]), ...changed]) }
  merged.dismissed = mergeList(base.dismissed, mine.dismissed, theirs.dismissed)
  return merged
}

export const inOrder = (parts: Part[]) => parts.toSorted((a, b) => a.dates.start.localeCompare(b.dates.start) || a.dates.end.localeCompare(b.dates.end))

/** A city that either of them took out is gone, and what either of them added is there. */
function mergeParts(base: Part[], mine: Part[], theirs: Part[]) {
  const find = (parts: Part[], { id }: Part) => parts.find((part) => part.id === id)
  const merged = theirs.flatMap((part) => {
    const [before, here] = [find(base, part), find(mine, part)]
    if (!here) return before ? [] : [part]
    return [before ? mergePart(before, here, part) : here]
  })
  merged.push(...mine.filter((part) => !find(base, part) && !find(theirs, part)))
  // Each took out another one, and nothing would be left
  return merged.length ? inOrder(merged).slice(0, MAX_PARTS) : theirs
}

/**
 * Two versions of a trip, both made from `base`. Cities and places are merged one by one. For the rest, what changed
 * here wins over what changed there, and what didn't change here gives way.
 */
export function mergeTrip(base: Trip | undefined, mine: Trip, theirs: Trip): Trip {
  if (theirs.deleted) return plain(theirs)
  if (mine.deleted || !base) return plain(mine)
  const merged = { ...plain(theirs), updated: Math.max(mine.updated, theirs.updated) }
  take(merged, base, mine, ['people', 'pace', 'currency'])
  for (const key of things) {
    const list = mergeThings<Things[typeof key][number]>(base[key], mine[key], theirs[key])
    if (list.length) Object.assign(merged, { [key]: list })
    else delete merged[key]
  }
  merged.parts = mergeParts(base.parts, mine.parts, theirs.parts)
  return merged
}

/** `next`, with the parts that didn't change taken from `old`, so that the days aren't planned again for nothing. */
const reuseIn = <T extends object>(old: T, next: T) =>
  Object.fromEntries(Object.entries(next).map(([key, value]) => [key, same(old[key as keyof T], value) ? old[key as keyof T] : value])) as T
const reuse = (old: Trip, next: Trip) => {
  const parts = next.parts.map((part) => reuseIn(old.parts.find(({ id }) => id === part.id) ?? part, part))
  return reuseIn(old, { ...next, parts })
}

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
