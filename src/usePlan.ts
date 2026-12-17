import { use, useEffect, useMemo, useState } from 'react'
import { changeTrip } from './account.ts'
import { isGuide, isPlace, placeOf } from './cities/index.ts'
import { addDays, countDays, hasDates, weekdayIndex } from './dates.ts'
import { loadStreets } from './maps.ts'
import { planDays, type Day } from './plan.ts'
import { styleOf, travel } from './travel.ts'
import { madeFor, type Trip } from './trips.ts'

/** The plan for the trip, once the streets for its walks are there: made from the kept places, until it is changed by hand. */
export function usePlan(trip: Trip) {
  const { dates, plan, hotel, arrive, depart } = trip
  const { start, stops, walk } = styleOf(trip, trip.group?.travel ?? travel)
  const kept = useMemo(() => trip.kept.filter(isPlace), [trip.kept])
  // Our guides already know the walks between their own places
  if (!isGuide(trip.city) || hotel || kept.some((id) => !placeOf(id)!.layout)) use(loadStreets(trip.city))
  const length = countDays(dates)
  const isDated = hasDates(dates)
  const dayDates = useMemo(() => Array.from({ length }, (_, i) => addDays(dates.start, i)), [dates.start, length])
  const calendar = useMemo(
    () =>
      dayDates.map((date, i): Day => ({
        weekday: isDated ? weekdayIndex(date) : undefined,
        start: Math.max(start * 60, (i === 0 && arrive) || 0),
        end: i === length - 1 ? depart : undefined,
        hotel,
        stops,
        walk,
      })),
    [dayDates, length, isDated, start, stops, walk, arrive, depart, hotel],
  )
  const automatic = useMemo(() => planDays(kept, calendar), [kept, calendar])
  const isEdited = plan?.for === madeFor(dates, kept) && plan.days.length === length && plan.days.flat().every(isPlace)
  const setDays = (days: string[][], keptNow = kept) =>
    changeTrip(trip, { kept: keptNow, plan: { for: madeFor(dates, keptNow), days } })
  return { kept, days: isEdited ? plan.days : automatic, dayDates, calendar, setDays }
}

/** True once the service worker has finished saving every file. */
export function useOffline() {
  const [offline, setOffline] = useState(false)
  useEffect(() => void navigator.serviceWorker?.ready.then(() => setOffline(true)), [])
  return offline
}
