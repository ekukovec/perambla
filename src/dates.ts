// Dates are 'YYYY-MM-DD' strings, handled in UTC so a trip never shifts by a day.
const DAY = 86_400_000
/** Only there to stop nonsense */
export const MAX_DAYS = 60

export type Dates = { start: string; end: string }

export const addDays = (date: string, days: number) =>
  new Date(Date.parse(date) + days * DAY).toISOString().slice(0, 10)

export const countDays = ({ start, end }: Dates) =>
  Math.round((Date.parse(end) - Date.parse(start)) / DAY) + 1

export const daysFrom = (start: string, days: number): Dates => ({ start, end: addDays(start, days - 1) })

/** A trip without dates starts here. Only its number of days counts, it sorts last, and it's never today. */
const SOMEDAY = '2100-01-01'
export const someday = (days: number) => daysFrom(SOMEDAY, days)
export const hasDates = ({ start }: Dates) => start < SOMEDAY

export const isDates = (d: unknown): d is Dates => {
  const days = countDays((d ?? {}) as Dates)
  return days >= 1 && days <= MAX_DAYS
}

/**
 * May 14 and weeks from Sunday for people in America, 14 May and Monday for everyone else. A browser's language alone
 * doesn't tell: American English is common all over the world.
 */
export const isAmerican = (language: string, zone: string) => /-US$/i.test(language) && /^(America|US)\/|Honolulu$/.test(zone)
const american = isAmerican(globalThis.navigator?.language ?? '', new Intl.DateTimeFormat().resolvedOptions().timeZone)
export const FIRST_WEEKDAY = american ? 6 : 0

const format = (options: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat(american ? 'en-US' : 'en-GB', { ...options, timeZone: 'UTC' })

const count = (n: number) => `${n} ${n === 1 ? 'day' : 'days'}`

/** Such as '14 to 16 May', with the year if it isn't this one, or '3 days, no dates yet' */
export function formatRange(dates: Dates) {
  if (!hasDates(dates)) return `${count(countDays(dates))}, no dates yet`
  const [start, end] = [new Date(dates.start), new Date(dates.end)]
  const text = format({ day: 'numeric', month: 'long' }).formatRange(start, end).replace(/\s*–\s*/, ' to ')
  return dates.end.slice(0, 4) === today().slice(0, 4) ? text : `${text}${american ? ',' : ''} ${dates.end.slice(0, 4)}`
}

/** The days between two stays that neither covers, if there are any */
export const gapBetween = (before: Dates, after: Dates): Dates | undefined =>
  hasDates(after) && addDays(before.end, 1) < after.start ? { start: addDays(before.end, 1), end: addDays(after.start, -1) } : undefined

/** '15 January', '15 and 16 January', '15 to 18 January' */
export const formatDays = (dates: Dates) => (countDays(dates) === 2 ? formatRange(dates).replace(' to ', ' and ') : formatRange(dates))

/** Such as 'May 2027' */
export const formatMonth = (date: string) => format({ month: 'long', year: 'numeric' }).format(new Date(date))

/** Such as 'May' */
export const monthOf = (date: string) => format({ month: 'long' }).format(new Date(date))

/** A day of a trip: 'Friday 14', or 'Day 1' while there are no dates */
export const dayName = (dates: Dates, index: number, weekday: 'long' | 'short' = 'long') => {
  // Days count on from one city to the next
  if (!hasDates(dates)) return `Day ${countDays({ start: SOMEDAY, end: dates.start }) + index}`
  const date = new Date(addDays(dates.start, index))
  return `${format({ weekday }).format(date)} ${date.getUTCDate()}`
}

/** Such as 'Friday 14' */
export const dayOf = (date: string) => dayName({ start: date, end: date }, 0)

export const weekday = (date: string) => format({ weekday: 'long' }).format(new Date(date))

/** Such as '1 January 2025' */
export const formatDate = (date: string) => format({ day: 'numeric', month: 'long', year: 'numeric' }).format(new Date(date))

/** Such as 'Friday 14 May' */
export const formatDay = (date: string) => format({ weekday: 'long', day: 'numeric', month: 'long' }).format(new Date(date))

/** 0 for Monday to 6 for Sunday */
export const weekdayIndex = (date: string) => (new Date(date).getUTCDay() + 6) % 7

const WORDS = ['One day', 'Two days', 'Three days', 'Four days', 'Five days', 'Six days', 'Seven days']
export const daysInWords = (days: number) => WORDS[days - 1] ?? `${days} days`
export const lengthInWords = (dates: Dates) => daysInWords(countDays(dates))

export const today = () => new Date().toISOString().slice(0, 10)

/** Such as 9:05 */
export const clock = (minutes: number) =>
  `${Math.floor(minutes / 60)}:${String(minutes % 60).padStart(2, '0')}`

/** A moment as date and minutes after midnight on a city's own clock, or on this device's. */
export function cityTime(moment: Date, zone?: string) {
  const text = moment.toLocaleString('sv-SE', { timeZone: zone }) // 2027-05-14 13:20:00
  return { date: text.slice(0, 10), minutes: toMinutes(text.slice(11)) }
}

/** The moment when a city's own clock shows this */
export function momentIn(date: string, minutes: number, zone: string) {
  const asIfUtc = Date.parse(date) + minutes * 60_000
  const there = cityTime(new Date(asIfUtc), zone)
  return new Date(2 * asIfUtc - Date.parse(there.date) - there.minutes * 60_000)
}

const toMinutes = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5))

/** For a time field, which says 09:05, and back */
export const toField = (minutes?: number) => (minutes === undefined ? '' : clock(minutes).padStart(5, '0'))
export const fromField = (time: FormDataEntryValue | null) => (time ? toMinutes(String(time)) : undefined)

/** To see a day of the trip before it comes: /app?at=2027-05-14T13:20&rain=13-16. Nothing is saved. */
export const preview = readPreview(globalThis.location?.search ?? '')

export function readPreview(search: string) {
  const query = new URLSearchParams(search)
  const at = query.get('at') ?? ''
  if (!/^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(at) || Number.isNaN(Date.parse(at))) return null
  return { date: at.slice(0, 10), minutes: toMinutes(at.slice(11)), rain: query.get('rain') }
}

export const cityNow = (zone?: string) =>
  preview
    ? { date: preview.date, minutes: preview.minutes + Math.floor(performance.now() / 60_000) }
    : cityTime(new Date(), zone)
