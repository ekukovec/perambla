import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { clock, dayName, formatDay, fromField, hasDates, toField, type Dates } from './dates.ts'
import type { Day, Stop } from './plan.ts'
import { MAX_NOTE, type Detail } from './trips.ts'

type Props = {
  stop: Stop
  detail: Detail
  dates: Dates
  dayDates: string[]
  calendar: Day[]
  day: number
  /** What it could be swapped for */
  swaps: () => ReactNode
  onMove: (day: number) => void
  onDetail: (detail: Detail) => void
  onRemove: () => void
  onClose: () => void
}

/** Everything someone can do with one stop. It slides over the plan, and Escape or a tap next to it closes it. */
export function StopSheet({ stop, detail, dates, dayDates, calendar, day, swaps, onMove, onDetail, onRemove, onClose }: Props) {
  const [open, setOpen] = useState<'time' | 'swap' | 'note'>()
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => dialog.current?.showModal(), [])
  const { place } = stop
  const toggle = (part: typeof open) => setOpen(open === part ? undefined : part)
  const save = (read: (data: FormData) => Partial<Detail>) => (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    onDetail({ ...detail, ...read(new FormData(event.currentTarget)) })
  }

  return (
    <dialog ref={dialog} className="sheet" aria-labelledby="stop-name" onClose={onClose} onClick={(event) => event.target === dialog.current && onClose()}>
      <div>
        <header>
          <div>
            <h2 id="stop-name">{place.name}</h2>
            <p className="note">
              {clock(stop.arrive)} · {hasDates(dates) ? formatDay(dayDates[day]) : dayName(dates, day)}
            </p>
          </div>
          <button className="close" aria-label="Close" onClick={onClose}>
            ×
          </button>
        </header>
        {place.why && <p className="prose">{place.why}</p>}
        {place.open && <p className="note">Open {place.open}</p>}
        {dayDates.length > 1 && (
          <div role="group" aria-labelledby="move-label">
            <p id="move-label">Move to another day</p>
            <div className="days">
              {dayDates.map((date, i) => (
                <button key={date} aria-label={dayName(dates, i)} aria-pressed={i === day} disabled={i !== day && !calendar[i].stops} onClick={() => i !== day && onMove(i)}>
                  {dayName(dates, i, 'short')}
                </button>
              ))}
            </div>
          </div>
        )}
        <ul className="rows">
          <li>
            <button aria-expanded={open === 'time'} onClick={() => toggle('time')}>
              {detail.time === undefined ? 'Set a fixed time' : 'Change the fixed time'}
              <span>{detail.time !== undefined && clock(detail.time)}</span>
            </button>
            {open === 'time' && (
              <form onSubmit={save((data) => ({ time: fromField(data.get('time')) }))}>
                <label className="field">
                  When do you have to be there?
                  <input type="time" name="time" required defaultValue={toField(detail.time ?? stop.arrive)} />
                </label>
                <button className="button ink">Save</button>
                {detail.time !== undefined && (
                  <button type="button" className="quiet" onClick={() => onDetail({ ...detail, time: undefined })}>
                    No fixed time
                  </button>
                )}
              </form>
            )}
          </li>
          {!place.own && (
            <li>
              <button aria-expanded={open === 'swap'} onClick={() => toggle('swap')}>
                Swap for another place
              </button>
              {open === 'swap' && swaps()}
            </li>
          )}
          <li>
            <button aria-expanded={open === 'note'} onClick={() => toggle('note')}>
              {detail.note ? 'Change the note' : 'Write a note'}
            </button>
            {open === 'note' && (
              <form onSubmit={save((data) => ({ note: String(data.get('note')).trim() || undefined }))}>
                <label className="field">
                  Note
                  <textarea name="note" rows={3} maxLength={MAX_NOTE} defaultValue={detail.note} />
                </label>
                <button className="button ink">Save</button>
              </form>
            )}
          </li>
          <li>
            <button className="take-out" onClick={onRemove}>
              Take it out
            </button>
          </li>
        </ul>
      </div>
    </dialog>
  )
}
