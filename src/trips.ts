import { isDates, type Dates } from './dates.ts'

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

/** A clean copy of a trip from storage or from the network, or undefined if it isn't one. */
export function readTrip(value: unknown): Trip | undefined {
  const { id, city, dates, kept, plan, progress, dismissed, updated, deleted, dirty } = (value ?? {}) as Trip
  const isValid =
    isId(id) &&
    isId(city) &&
    isDate(dates?.start) &&
    isDate(dates.end) &&
    isDates(dates) &&
    isIds(kept) &&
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
