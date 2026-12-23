import { useEffect, useRef, useState, type KeyboardEvent } from 'react'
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
  hasTwo?: boolean
}

const after = (month: string) => addDays(`${month}-01`, 31).slice(0, 7)
const lastOf = (month: string) => addDays(`${after(month)}-01`, -1)
const place = (date: string) => ((weekdayIndex(date) - FIRST_WEEKDAY + 7) % 7) + 1

/** The first tap is the first day, the second tap the last one. After that it starts again. `hasTwo` shows two months where there's room (CSS). */
export function Calendar({ dates, onChange, length, near, taken = [], onRefuse, hasTwo }: Props) {
  const [month, setMonth] = useState(() => (dates?.start ?? near ?? today()).slice(0, 7))
  const [isEndNext, setEndNext] = useState(false)
  const shown = hasTwo ? [month, after(month)] : [month]
  // The days are one stop for Tab, and the arrow keys move between them: the chosen first day, or the first one that can be chosen
  const [at, setAt] = useState<string>()
  const box = useRef<HTMLDivElement>(null)
  const isMoved = useRef(false)
  // The second month only shows where there's room (CSS)
  const onScreen = hasTwo && matchMedia('(min-width: 1100px)').matches ? shown : [month]
  const visible = (date: string) => onScreen.includes(date.slice(0, 7)) && date >= today()
  const tabStop = [at, dates?.start].find((date) => date && visible(date)) ?? [`${month}-01`, today()].sort().at(-1)!
  useEffect(() => {
    if (!isMoved.current) return
    isMoved.current = false
    box.current?.querySelector<HTMLElement>(`[data-date="${at}"]`)?.focus()
  }, [at, month])
  const move = (event: KeyboardEvent<HTMLDivElement>) => {
    const step = ({ ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 } as Record<string, number>)[event.key]
    const from = (event.target as HTMLElement).dataset.date
    if (!step || !from) return
    event.preventDefault()
    const to = addDays(from, step)
    if (to < today()) return
    const button = box.current?.querySelector<HTMLElement>(`[data-date="${to}"]`)
    // A month that isn't on screen, or the second one where there's only room for one, comes first
    if (!button?.checkVisibility()) setMonth(to.slice(0, 7))
    isMoved.current = true
    setAt(to)
  }

  const choose = (date: string) => {
    setAt(date)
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
    <div ref={box} className={hasTwo ? 'calendar two' : 'calendar'}>
      <div className="month">
        <button type="button" aria-label="Earlier month" disabled={month <= today().slice(0, 7)} onClick={() => setMonth(addDays(`${month}-01`, -1).slice(0, 7))}>
          ‹
        </button>
        {shown.map((month) => (
          <p key={month} aria-live="polite">
            {formatMonth(`${month}-01`)}
          </p>
        ))}
        <button type="button" aria-label="Later month" onClick={() => setMonth(after(month))}>
          ›
        </button>
      </div>
      {shown.map((month) => (
        <div key={month} className="one-month">
          <div className="weekdays" aria-hidden="true">
            {Array.from({ length: 7 }, (_, i) => (
              // 1 January 2024 was a Monday
              <span key={i}>{weekday(addDays('2024-01-01', FIRST_WEEKDAY + i)).slice(0, 3)}</span>
            ))}
          </div>
          <div className="month-days" onKeyDown={move}>
            {Array.from({ length: countDays({ start: `${month}-01`, end: lastOf(month) }) }, (_, i) => addDays(`${month}-01`, i)).map((date, i) => {
              const isIn = !!dates && dates.start <= date && date <= dates.end
              const isEdge = date === dates?.start || date === dates?.end
              const other = takenOn(date)
              return (
                <button
                  key={date}
                  type="button"
                  data-date={date}
                  tabIndex={date === tabStop ? 0 : -1}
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
        </div>
      ))}
      {/* Only for a month with a marked day. ponytail: with two months, also when the second one is hidden on a narrow screen */}
      {taken.some((other) => isSharing(other.dates, { start: `${month}-01`, end: lastOf(shown.at(-1)!) })) && <p className="legend">A trip you already have</p>}
    </div>
  )
}
