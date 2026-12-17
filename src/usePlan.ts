import { useEffect, useMemo, useState } from 'react'
import { addDays, countDays, weekdayIndex, type Dates } from './dates.ts'
import { isPlace, planDays } from './plan.ts'
import { load, save } from './storage.ts'

// A plan changed by hand is only kept while the dates and kept places it was made for stay the same.
type Edited = { for: string; days: string[][] } | null
const isEdited = (value: unknown): value is Edited => {
  const days = (value as Edited)?.days
  return Array.isArray(days) && days.every((ids) => Array.isArray(ids) && ids.every(isPlace))
}

/** The plan for the trip: made from the kept places, until it is changed by hand. */
export function usePlan(dates: Dates, kept: string[]) {
  const [edited, setEdited] = useState(() => load<Edited>('plan', null, isEdited))
  const length = countDays(dates)
  const dayDates = useMemo(() => Array.from({ length }, (_, i) => addDays(dates.start, i)), [dates.start, length])
  const weekdays = useMemo(() => dayDates.map(weekdayIndex), [dayDates])
  const madeFor = (ids: string[]) => [dates.start, length, ...[...ids].sort()].join(' ')
  const automatic = useMemo(() => planDays(kept, weekdays), [kept, weekdays])
  const days = edited?.for === madeFor(kept) && edited.days.length === length ? edited.days : automatic
  useEffect(() => save('plan', edited), [edited])
  const setDays = (days: string[][], keptNow = kept) => setEdited({ for: madeFor(keptNow), days })
  return { days, dayDates, weekdays, setDays }
}

/** True once the service worker has finished saving every file. */
export function useOffline() {
  const [offline, setOffline] = useState(false)
  useEffect(() => void navigator.serviceWorker?.ready.then(() => setOffline(true)), [])
  return offline
}
