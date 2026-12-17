import { use, useEffect, useMemo, useState } from 'react'
import { changePart } from './account.ts'
import { isGuide, isPlace, placeOf } from './cities/index.ts'
import { addDays, countDays, hasDates, weekdayIndex } from './dates.ts'
import { loadStreets } from './maps.ts'
import { keepArranged, planDays, schedule, type Day } from './plan.ts'
import { styleOf, travel } from './travel.ts'
import { madeFor, type Part, type Trip } from './trips.ts'
import { limitsOf } from './way.ts'

/** Our guides already know the walks between their own places */
const needsStreets = ({ city, hotel }: Part, kept: string[]) => !isGuide(city) || !!hotel || kept.some((id) => !placeOf(id)!.layout)

/** What the planner has to know about each day in a city */
function calendarOf(trip: Trip, part: Part): Day[] {
  const { dates, hotel, details } = part
  const { start, stops, walk } = styleOf(trip, trip.group?.travel ?? travel)
  const times = timesOf(details)
  return limitsOf(trip, part).map((limit, i) => ({
    weekday: hasDates(dates) ? weekdayIndex(addDays(dates.start, i)) : undefined,
    start: Math.max(start * 60, limit.start ?? 0),
    end: limit.end,
    hotel,
    stops: limit.away ? 0 : stops,
    walk,
    ...(times && { times }),
  }))
}

const arrange = ({ plan, dates }: Pick<Part, 'plan' | 'dates'>, kept: string[], calendar: Day[]) =>
  plan ? keepArranged(plan, dates, kept, calendar) : planDays(kept, calendar)

/** The plan for one city of a trip, once the streets for its walks are there: made from the kept places, until it is changed by hand. */
export function usePlan(trip: Trip, part: Part) {
  const { dates, plan } = part
  const kept = useMemo(() => part.kept.filter(isPlace), [part.kept])
  if (needsStreets(part, kept)) use(loadStreets(part.city))
  const length = countDays(dates)
  const dayDates = useMemo(() => Array.from({ length }, (_, i) => addDays(dates.start, i)), [dates.start, length])
  // As text, so that a change in another city doesn't plan this one again for nothing
  const text = JSON.stringify(calendarOf(trip, part))
  const calendar = useMemo((): Day[] => JSON.parse(text), [text])
  const days = useMemo(() => arrange({ plan, dates }, kept, calendar), [plan, dates, kept, calendar])
  /** Saves days arranged by hand, with whatever else changed along with them */
  const setDays = (days: string[][], { kept: keptNow = kept, ...more }: Partial<Part> = {}) =>
    changePart(trip, part, { ...more, kept: keptNow, plan: { for: madeFor(dates, keptNow), days } })
  return { kept, days, dayDates, calendar, setDays }
}

/** The days of every city of a trip, with their times */
export function useAllPlans(trip: Trip) {
  const { parts } = trip
  for (const part of parts) if (needsStreets(part, part.kept.filter(isPlace))) use(loadStreets(part.city))
  const text = JSON.stringify(parts.map((part) => calendarOf(trip, part)))
  return useMemo(() => {
    const calendars: Day[][] = JSON.parse(text)
    const plans = parts.map((part, p) => arrange(part, part.kept.filter(isPlace), calendars[p]).map((ids, i) => schedule(ids, calendars[p][i])))
    return { calendars, plans }
  }, [parts, text])
}

/** The fixed times among what someone noted about their stops */
export function timesOf(details: Part['details']) {
  const fixed = Object.entries(details ?? {}).flatMap(([id, { time }]) => (time === undefined ? [] : [[id, time] as const]))
  return fixed.length ? Object.fromEntries(fixed) : undefined
}

/** True once the service worker has finished saving every file. */
export function useOffline() {
  const [offline, setOffline] = useState(false)
  useEffect(() => void navigator.serviceWorker?.ready.then(() => setOffline(true)), [])
  return offline
}
