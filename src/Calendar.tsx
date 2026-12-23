import { useState } from 'react'
import { FIRST_WEEKDAY, MAX_DAYS, addDays, countDays, daysFrom, formatDay, formatMonth, today, weekday, weekdayIndex, type Dates } from './dates.ts'
import { isSharing } from './trips.ts'

/** A trip someone already has on some of these days */
export type Taken = { name: string; dates: Dates; /** To open it from the message */ id?: string }

type Props = {
  dates?: Dates
  /** `isEnd` when the tap chose the last day, not the first */
  onChange: (dates: Dates, isEnd: boolean) => void
  /** With a fixed number of days, one tap on the first day is enough. */
  length?: number
  /** The day to show first, while there are no dates */
  near?: string
  /** Other trips. Their days are marked, and a choice that shares one goes to `onRefuse` instead */
  taken?: Taken[]
  onRefuse?: (other: Taken) => void
}

/** The first tap is the first day, the second tap the last one. After that it starts again. */
export function Calendar({ dates, onChange, length, near, taken = [], onRefuse }: Props) {
  const [month, setMonth] = useState(() => (dates?.start ?? near ?? today()).slice(0, 7))
  const [isEndNext, setEndNext] = useState(false)
  const first = `${month}-01`
  const next = addDays(first, 31).slice(0, 7)
  const days = countDays({ start: first, end: addDays(`${next}-01`, -1) })
  const place = (date: string) => ((weekdayIndex(date) - FIRST_WEEKDAY + 7) % 7) + 1

  const choose = (date: string) => {
    const range = dates && { start: dates.start, end: date }
    const isEnd = !length && isEndNext && range && date >= range.start && countDays(range) <= MAX_DAYS
    const next = length ? daysFrom(date, length) : isEnd ? range : { start: date, end: date }
    // One trip per date: the range stays as it was
    const other = taken.find((other) => isSharing(other.dates, next))
    if (other) return onRefuse?.(other)
    onChange(next, !!isEnd)
    setEndNext(!isEnd)
  }
  const takenOn = (date: string) => taken.find((other) => isSharing(other.dates, { start: date, end: date }))

  return (
    <div className="calendar">
      <div className="month">
        <button type="button" aria-label="Earlier month" disabled={month <= today().slice(0, 7)} onClick={() => setMonth(addDays(first, -1).slice(0, 7))}>
          ‹
        </button>
        <p aria-live="polite">{formatMonth(first)}</p>
        <button type="button" aria-label="Later month" onClick={() => setMonth(next)}>
          ›
        </button>
      </div>
      <div className="weekdays" aria-hidden="true">
        {Array.from({ length: 7 }, (_, i) => (
          // 1 January 2024 was a Monday
          <span key={i}>{weekday(addDays('2024-01-01', FIRST_WEEKDAY + i)).slice(0, 3)}</span>
        ))}
      </div>
      <div className="month-days">
        {Array.from({ length: days }, (_, i) => addDays(first, i)).map((date, i) => {
          const isIn = !!dates && dates.start <= date && date <= dates.end
          const isEdge = date === dates?.start || date === dates?.end
          const other = takenOn(date)
          return (
            <button
              key={date}
              type="button"
              aria-label={formatDay(date) + (other ? `, you have a trip: ${other.name}` : '')}
              aria-pressed={isIn}
              className={[isEdge && 'edge', other && 'taken'].filter(Boolean).join(' ') || undefined}
              disabled={date < today()}
              style={i ? undefined : { gridColumnStart: place(date) }}
              onClick={() => choose(date)}
            >
              {i + 1}
            </button>
          )
        })}
      </div>
      {/* Only for a month with a marked day */}
      {taken.some((other) => isSharing(other.dates, { start: first, end: addDays(`${next}-01`, -1) })) && <p className="legend">A trip you already have</p>}
    </div>
  )
}
