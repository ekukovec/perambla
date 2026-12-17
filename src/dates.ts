// Dates are 'YYYY-MM-DD' strings, handled in UTC so a trip never shifts by a day.
const DAY = 86_400_000
export const MAX_DAYS = 7

export type Dates = { start: string; end: string }

export const addDays = (date: string, days: number) =>
  new Date(Date.parse(date) + days * DAY).toISOString().slice(0, 10)

export const countDays = ({ start, end }: Dates) =>
  Math.round((Date.parse(end) - Date.parse(start)) / DAY) + 1

/** Moving the start keeps the trip the same length. */
export const moveStart = (dates: Dates, start: string): Dates => ({
  start,
  end: addDays(start, countDays(dates) - 1),
})

export const isDates = (d: unknown): d is Dates => {
  const days = countDays((d ?? {}) as Dates)
  return days >= 1 && days <= MAX_DAYS
}

const format = (options: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat('en-GB', { ...options, timeZone: 'UTC' })

export const formatRange = ({ start, end }: Dates) =>
  format({ day: 'numeric', month: 'long' }).formatRange(new Date(start), new Date(end))

export const weekday = (date: string) => format({ weekday: 'long' }).format(new Date(date))

/** Such as 'Friday 14 May' */
export const formatDay = (date: string) => format({ weekday: 'long', day: 'numeric', month: 'long' }).format(new Date(date))

/** 0 for Monday to 6 for Sunday */
export const weekdayIndex = (date: string) => (new Date(date).getUTCDay() + 6) % 7

const WORDS = ['One day', 'Two days', 'Three days', 'Four days', 'Five days', 'Six days', 'Seven days']
export const daysInWords = (days: number) => WORDS[days - 1]
export const lengthInWords = (dates: Dates) => daysInWords(countDays(dates))

export const today = () => new Date().toISOString().slice(0, 10)

/**
 * A moment as date and minutes after midnight on the city's own clock.
 * ponytail: every city so far shares Copenhagen's clock. Give cities a time zone with the first that doesn't.
 */
export function cityTime(moment: Date) {
  const text = moment.toLocaleString('sv-SE', { timeZone: 'Europe/Copenhagen' }) // 2027-05-14 13:20:00
  return { date: text.slice(0, 10), minutes: toMinutes(text.slice(11)) }
}

const toMinutes = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5))

/** To see a day of the trip before it comes: /app?at=2027-05-14T13:20&rain=13-16. Nothing is saved. */
export const preview = readPreview(globalThis.location?.search ?? '')

export function readPreview(search: string) {
  const query = new URLSearchParams(search)
  const at = query.get('at') ?? ''
  if (!/^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(at) || Number.isNaN(Date.parse(at))) return null
  return { date: at.slice(0, 10), minutes: toMinutes(at.slice(11)), rain: query.get('rain') }
}

export const cityNow = () =>
  preview
    ? { date: preview.date, minutes: preview.minutes + Math.floor(performance.now() / 60_000) }
    : cityTime(new Date())
