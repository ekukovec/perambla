import { useEffect, useRef, useState, useSyncExternalStore, type KeyboardEvent, type ReactNode } from 'react'
import { activeTrips, addressOf, changeTrip, nameOfTrip, newPart, newTrip, useAccount } from './account.ts'
import { Calendar, type Taken } from './Calendar.tsx'
import { MAX_DAYS, countDays, formatDay, formatRange, hasDates, someday, type Dates } from './dates.ts'
import { CityField, Refused, Stepper } from './NewTrip.tsx'
import { usualPace } from './travel.ts'
import type { City } from './places.ts'
import { MAX_PEOPLE, datesOf } from './trips.ts'

type Field = 'where' | 'when' | 'who'

const PHONE = '(max-width: 699.98px)'
const subscribe = (onChange: () => void) => {
  const query = matchMedia(PHONE)
  query.addEventListener('change', onChange)
  return () => query.removeEventListener('change', onChange)
}
/** On a phone the search opens as a page of its own */
const useIsPhone = () => useSyncExternalStore(subscribe, () => matchMedia(PHONE).matches)

/** What takes the focus when a field opens */
const FIRST = { where: 'input', when: '.month-days [aria-pressed="true"], .month-days button:not(:disabled), .stepper button', who: '[aria-label="More: Adults"]' }

const inDays = (days: number) => `${days} ${days === 1 ? 'day' : 'days'}`
const count = (n: number, one: string, more: string) => `${n} ${n === 1 ? one : more}`

type Props = { start?: City; opens?: Field; /** Told the chosen dates, for the getaways below */ onDates?: (dates?: Dates) => void }

/** Where, when and who, then "Start planning": an unsaved trip, and its Places. Without dates it's "3 days, no dates yet". */
export function Search({ start, opens, onDates }: Props) {
  const { trips } = useAccount()
  const isPhone = useIsPhone()
  const [city, setCity] = useState(start)
  // From Today, or from a getaway on taken dates, it opens on its own: on a phone as a page
  const [open, setOpen] = useState(opens)
  const [dates, setDates] = useState<Dates>()
  // The first day is chosen, the last one not yet
  const [isHalf, setHalf] = useState(false)
  const [isUndated, setUndated] = useState(false)
  const [days, setDays] = useState(3)
  useEffect(() => onDates?.(!isUndated && !isHalf ? dates : undefined), [onDates, dates, isHalf, isUndated])
  const [people, setPeople] = useState({ adults: 2, children: 0 })
  const [refused, setRefused] = useState<Taken>()
  const [error, setError] = useState('')
  const box = useRef<HTMLElement>(null)
  // Where the focus goes next, as a selector inside the search
  const [focus, setFocus] = useState(() => (open ? { to: FIRST[open] } : undefined))
  useEffect(() => void (focus && box.current?.querySelector<HTMLElement>(focus.to)?.focus()), [focus])
  const isStarted = useRef(false)

  // Your other trips, unsaved ones too. Trips without dates never clash
  const taken = activeTrips(trips).flatMap((trip) => (hasDates(datesOf(trip)) ? [{ id: trip.id, name: nameOfTrip(trip), dates: datesOf(trip) }] : []))
  const total = people.adults + people.children

  // A message about one field is old news once another one opens
  const show = (field: Field) => {
    setOpen(field)
    setError('')
    setFocus({ to: FIRST[field] })
  }
  // Back to the field's own button, on a phone too
  const close = (field: Field) => {
    setOpen(undefined)
    setError('')
    setFocus({ to: `[data-field="${field}"]` })
  }
  const onKey = (field: Field) => (event: KeyboardEvent) => {
    if (event.key !== 'Escape') return
    event.stopPropagation()
    close(field)
  }
  const begin = () => {
    if (!city) {
      show('where')
      return setError('Choose a town first.')
    }
    if (isStarted.current) return
    isStarted.current = true
    const when = !isUndated && dates ? dates : someday(days)
    const trip = newTrip(city.id)
    changeTrip(trip, { parts: [newPart(city.id, when)], people, pace: usualPace() })
    location.hash = addressOf(trip, '#places', city.id)
  }

  const whenText = isUndated ? inDays(days) : !dates ? 'Add dates' : isHalf ? `From ${formatDay(dates.start)}` : formatRange(dates)
  const whoText = [count(people.adults, 'adult', 'adults'), people.children > 0 && count(people.children, 'child', 'children')].filter(Boolean).join(', ')
  const summary = !dates ? 'Tap the first day.' : isHalf ? `From ${formatDay(dates.start)}. Now tap the last day.` : `${formatRange(dates)}, ${inDays(countDays(dates))}`

  const where = (
    <CityField
      label="Where"
      placeholder="Choose a town"
      value={city?.name}
      hasGuides={open === 'where'}
      onFocus={() => setOpen('where')}
      onChoose={(city) => {
        setCity(city)
        setError('')
        show('when')
      }}
    />
  )
  const when = (
    <>
      {isUndated ? (
        <>
          <Stepper label="How many days?" value={days} min={1} max={MAX_DAYS} onChange={setDays} />
          <button className="quiet" onClick={() => setUndated(false)}>
            Choose dates instead
          </button>
        </>
      ) : (
        <>
          <Calendar
            dates={dates}
            taken={taken}
            onRefuse={setRefused}
            onChange={(dates, isEnd) => {
              setDates(dates)
              setHalf(!isEnd)
              setRefused(undefined)
              if (isEnd) setFocus({ to: '.done' })
            }}
          />
          <p className="summary" aria-live="polite">
            {summary}
          </p>
          <Refused
            other={refused}
            onClear={() => {
              setDates(undefined)
              setRefused(undefined)
            }}
          />
          <button
            className="quiet"
            onClick={() => {
              setUndated(true)
              setDates(undefined)
              setRefused(undefined)
              setFocus({ to: '.stepper button:last-of-type' })
            }}
          >
            I don’t know the dates yet
          </button>
        </>
      )}
      <button className="quiet done" onClick={() => (isPhone ? show('who') : close('when'))}>
        Done
      </button>
    </>
  )
  const who = (
    <>
      <Stepper label="Adults" value={people.adults} min={1} max={people.adults + MAX_PEOPLE - total} onChange={(adults) => setPeople({ ...people, adults })} />
      <Stepper label="Children" value={people.children} min={0} max={people.children + MAX_PEOPLE - total} onChange={(children) => setPeople({ ...people, children })} />
      {total >= MAX_PEOPLE && <p className="small">Up to {MAX_PEOPLE} people on one trip.</p>}
      <button className="quiet done" onClick={() => close('who')}>
        Done
      </button>
    </>
  )
  const panels = { where, when, who }
  const labels = { where: 'Where', when: 'When', who: 'Who' }
  const values = { where: city?.name ?? 'Choose a town', when: whenText, who: whoText }
  const fieldButton = (field: Field) => (
    <button className="search-field" data-field={field} aria-expanded={open === field} onClick={() => (open === field && !isPhone ? close(field) : show(field))}>
      <small>{labels[field]}</small>
      <span>{values[field]}</span>
    </button>
  )
  const startButton = (
    <button className="button ink" onClick={begin}>
      Start planning
    </button>
  )
  const panel = (field: Field, content: ReactNode) => (
    <div className="search-panel" data-panel={field} role="group" aria-label={labels[field]} onKeyDown={onKey(field)}>
      {content}
    </div>
  )

  if (isPhone && open)
    return (
      <section ref={box} className="search search-page" role="dialog" aria-modal="true" aria-labelledby="search-head" onKeyDown={(event) => event.key === 'Escape' && close(open)}>
        <button className="quiet close" onClick={() => close(open)}>
          Close
        </button>
        <h2 id="search-head">Where to?</h2>
        {(['where', 'when', 'who'] as const).map((field) => (
          <div key={field} className={open === field ? 'search-part open' : 'search-part'}>
            {open === field ? (field === 'where' ? where : panel(field, panels[field])) : fieldButton(field)}
          </div>
        ))}
        <div className="search-start">
          <p className="error" role="alert">
            {error}
          </p>
          {startButton}
        </div>
      </section>
    )
  return (
    <section ref={box} className="search" aria-labelledby="search-head">
      <h1 id="search-head">Where to?</h1>
      <div className="search-row">
        {isPhone ? (
          fieldButton('where')
        ) : (
          <div className="search-where" onKeyDown={(event) => event.key === 'Escape' && setOpen(undefined)}>
            {where}
          </div>
        )}
        {fieldButton('when')}
        {fieldButton('who')}
        {startButton}
      </div>
      <p className="small">Any town in the world. Perambla guides come first.</p>
      <p className="error" role="alert">
        {error}
      </p>
      {!isPhone && open && open !== 'where' && panel(open, panels[open])}
    </section>
  )
}
