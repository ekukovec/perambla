import { useEffect, useMemo, useState } from 'react'
import { changeTrip } from './account.ts'
import { isPlace } from './cities/index.ts'
import { addDays, countDays, weekdayIndex } from './dates.ts'
import { planDays } from './plan.ts'
import { travel } from './travel.ts'
import type { Trip } from './trips.ts'

/** The plan for the trip: made from the kept places, until it is changed by hand. */
export function usePlan(trip: Trip) {
  const { dates, plan } = trip
  const { start, stops, walk } = travel
  const kept = useMemo(() => trip.kept.filter(isPlace), [trip.kept])
  const length = countDays(dates)
  const dayDates = useMemo(() => Array.from({ length }, (_, i) => addDays(dates.start, i)), [dates.start, length])
  const weekdays = useMemo(() => dayDates.map(weekdayIndex), [dayDates])
  const madeFor = (ids: string[]) => [dates.start, length, ...[...ids].sort()].join(' ')
  // oxlint-disable-next-line react-hooks/exhaustive-deps -- the planner reads the travel preferences itself
  const automatic = useMemo(() => planDays(kept, weekdays), [kept, weekdays, start, stops, walk])
  const isEdited = plan?.for === madeFor(kept) && plan.days.length === length && plan.days.flat().every(isPlace)
  const setDays = (days: string[][], keptNow = kept) =>
    changeTrip(trip, { kept: keptNow, plan: { for: madeFor(keptNow), days } })
  return { kept, days: isEdited ? plan.days : automatic, dayDates, weekdays, setDays }
}

/** True once the service worker has finished saving every file. */
export function useOffline() {
  const [offline, setOffline] = useState(false)
  useEffect(() => void navigator.serviceWorker?.ready.then(() => setOffline(true)), [])
  return offline
}
