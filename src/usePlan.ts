import { use, useEffect, useMemo, useState } from 'react'
import { changePart } from './account.ts'
import { isGuide, isPlace, placeOf } from './cities/index.ts'
import { addDays, countDays, hasDates, weekdayIndex } from './dates.ts'
import { loadStreets } from './maps.ts'
import { planDays, type Day } from './plan.ts'
import { styleOf, travel } from './travel.ts'
import { madeFor, type Part, type Trip } from './trips.ts'
import { limitsOf, type Limit } from './way.ts'

/** The plan for one city of a trip, once the streets for its walks are there: made from the kept places, until it is changed by hand. */
export function usePlan(trip: Trip, part: Part) {
  const { dates, plan, hotel } = part
  const { start, stops, walk } = styleOf(trip, trip.group?.travel ?? travel)
  const kept = useMemo(() => part.kept.filter(isPlace), [part.kept])
  // Our guides already know the walks between their own places
  if (!isGuide(part.city) || hotel || kept.some((id) => !placeOf(id)!.layout)) use(loadStreets(part.city))
  const length = countDays(dates)
  const isDated = hasDates(dates)
  const dayDates = useMemo(() => Array.from({ length }, (_, i) => addDays(dates.start, i)), [dates.start, length])
  // As text, so that a change in another city doesn't plan this one again for nothing
  const limits = JSON.stringify(limitsOf(trip, part))
  const calendar = useMemo(() => {
    const ofDay: Limit[] = JSON.parse(limits)
    return dayDates.map((date, i): Day => ({
      weekday: isDated ? weekdayIndex(date) : undefined,
      start: Math.max(start * 60, ofDay[i].start ?? 0),
      end: ofDay[i].end,
      hotel,
      stops: ofDay[i].away ? 0 : stops,
      walk,
    }))
  }, [dayDates, limits, isDated, start, stops, walk, hotel])
  const automatic = useMemo(() => planDays(kept, calendar), [kept, calendar])
  const isEdited = plan?.for === madeFor(dates, kept) && plan.days.length === length && plan.days.flat().every(isPlace)
  const setDays = (days: string[][], keptNow = kept) =>
    changePart(trip, part, { kept: keptNow, plan: { for: madeFor(dates, keptNow), days } })
  return { kept, days: isEdited ? plan.days : automatic, dayDates, calendar, setDays }
}

/** True once the service worker has finished saving every file. */
export function useOffline() {
  const [offline, setOffline] = useState(false)
  useEffect(() => void navigator.serviceWorker?.ready.then(() => setOffline(true)), [])
  return offline
}
