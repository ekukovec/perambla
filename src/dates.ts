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

/** 0 for Monday to 6 for Sunday */
export const weekdayIndex = (date: string) => (new Date(date).getUTCDay() + 6) % 7

const WORDS = ['One day', 'Two days', 'Three days', 'Four days', 'Five days', 'Six days', 'Seven days']
export const lengthInWords = (dates: Dates) => WORDS[countDays(dates) - 1]

export const today = () => new Date().toISOString().slice(0, 10)
