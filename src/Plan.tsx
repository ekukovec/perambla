import { useEffect, useMemo, useState } from 'react'
import { addDays, countDays, weekday, weekdayIndex, type Dates } from './dates.ts'
import { Map } from './Map.tsx'
import { clock, isPlace, planDays, schedule, swapsFor, walkingMinutes, type Leg, type Stop, type Swap } from './plan.ts'
import { places } from './places.ts'
import { load, save } from './storage.ts'

// A plan changed by hand is only kept while the dates and kept places it was made for stay the same.
type Edited = { for: string; days: string[][] } | null
const isEdited = (value: unknown): value is Edited => {
  const days = (value as Edited)?.days
  return Array.isArray(days) && days.every((ids) => Array.isArray(ids) && ids.every(isPlace))
}

type Props = { dates: Dates; kept: string[]; onKept: (ids: string[]) => void }

export default function Plan({ dates, kept, onKept }: Props) {
  const [day, setDay] = useState(0)
  const [edited, setEdited] = useState(() => load<Edited>('plan', null, isEdited))
  const [swapping, setSwapping] = useState<string>()
  const [rearranging, setRearranging] = useState(false)
  const [offline, setOffline] = useState(false)

  const length = countDays(dates)
  const dayDates = useMemo(() => Array.from({ length }, (_, i) => addDays(dates.start, i)), [dates.start, length])
  const weekdays = useMemo(() => dayDates.map(weekdayIndex), [dayDates])
  const madeFor = (ids: string[]) => [dates.start, length, ...[...ids].sort()].join(' ')
  const key = madeFor(kept)
  const automatic = useMemo(() => planDays(kept, weekdays), [kept, weekdays])
  const days = edited?.for === key && edited.days.length === length ? edited.days : automatic
  useEffect(() => save('plan', edited), [edited])
  // Ready means the service worker has finished saving every file
  useEffect(() => void navigator.serviceWorker?.ready.then(() => setOffline(true)), [])

  const ids = days[day]
  const stops = schedule(ids, weekdays[day])
  const walking = walkingMinutes(stops)
  const left = places.filter((place) => kept.includes(place.id) && !days.flat().includes(place.id))

  const openDay = (index: number) => {
    setDay(index)
    setSwapping(undefined)
    setRearranging(false)
  }
  const move = (index: number, by: number) => {
    const next = [...ids]
    next.splice(index + by, 0, ...next.splice(index, 1))
    setEdited({ for: key, days: days.with(day, next) })
  }
  const swap = (old: string, { place, days: next, fromDay }: Swap) => {
    // A new place takes the old one's spot in your kept places too
    const isNew = fromDay === undefined && !kept.includes(place.id)
    const nextKept = isNew ? kept.map((id) => (id === old ? place.id : id)) : kept
    setEdited({ for: madeFor(nextKept), days: next })
    onKept(nextKept)
    setSwapping(undefined)
  }

  return (
    <main className="plan">
      <Map stops={stops} />
      <div className="day">
        <div className="plan-nav">
          <div className="filters" role="group" aria-label="Choose a day">
            {dayDates.map((date, i) => (
              <button key={date} aria-pressed={i === day} aria-label={weekday(date)} onClick={() => openDay(i)}>
                {weekday(date).slice(0, 3)}
              </button>
            ))}
          </div>
        </div>
        <header className="day-head">
          <h1>{weekday(dayDates[day])}</h1>
          <p className="note">
            {stops.length === 0
              ? 'Nothing planned yet.'
              : `${count(stops.length, 'stop')}${walking ? `, ${count(walking, 'minute')} of walking` : ''}`}
          </p>
        </header>
        <ol className="timeline">
          {stops.map((stop, i) => (
            <li key={stop.place.id}>
              {stop.leg && <p className="leg">{describeLeg(stop.leg)}</p>}
              <div className="stop">
                <span className="time">{clock(stop.arrive)}</span>
                <h2>{stop.place.name}</h2>
                {!rearranging && (
                  <button
                    className="quiet"
                    aria-label={`Swap ${stop.place.name}`}
                    aria-expanded={swapping === stop.place.id}
                    onClick={() => setSwapping(swapping === stop.place.id ? undefined : stop.place.id)}
                  >
                    Swap
                  </button>
                )}
                <div className="detail">
                  <p className="prose">{stop.place.why}</p>
                  {stop.closed && <p className="closed">{describeHours(stop, weekdays[day])}</p>}
                  {rearranging && (
                    <p className="moves">
                      {i > 0 && (
                        <button className="quiet" aria-label={`Move ${stop.place.name} earlier`} onClick={() => move(i, -1)}>
                          Earlier
                        </button>
                      )}
                      {i < stops.length - 1 && (
                        <button className="quiet" aria-label={`Move ${stop.place.name} later`} onClick={() => move(i, 1)}>
                          Later
                        </button>
                      )}
                    </p>
                  )}
                  {swapping === stop.place.id && (
                    <Swaps
                      swaps={swapsFor(days, day, i, weekdays)}
                      dayName={(index) => weekday(dayDates[index])}
                      onSwap={(choice) => swap(stop.place.id, choice)}
                    />
                  )}
                </div>
              </div>
            </li>
          ))}
        </ol>
        <footer className="plan-foot">
          {left.length > 0 && (
            <p>
              No room for {new Intl.ListFormat('en-GB').format(left.map((place) => place.name))}. Add a day, or swap
              something out.
            </p>
          )}
          {stops.length > 1 && (
            <button
              className="quiet"
              onClick={() => {
                setRearranging(!rearranging)
                setSwapping(undefined)
              }}
            >
              {rearranging ? 'Done' : 'Rearrange the day'}
            </button>
          )}
          <a className="quiet" href="#places">
            Change your places
          </a>
          <p>Opening hours can differ on public holidays, so check before you go.</p>
          {offline && <p role="status">Saved offline</p>}
        </footer>
      </div>
    </main>
  )
}

type SwapsProps = { swaps: Swap[]; dayName: (day: number) => string; onSwap: (swap: Swap) => void }

function Swaps({ swaps, dayName, onSwap }: SwapsProps) {
  if (!swaps.length) return <p className="closed">Nothing else is open at this time.</p>
  return (
    <ul className="swaps">
      {swaps.map((swap) => (
        <li key={swap.place.id}>
          <button onClick={() => onSwap(swap)}>
            {swap.place.name}
            <span>
              {swap.fromDay === undefined ? swap.place.area : `Trade with ${dayName(swap.fromDay)}`},{' '}
              {count(swap.minutes, 'minute')} of walking that day
            </span>
          </button>
        </li>
      ))}
    </ul>
  )
}

const count = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`

function describeLeg({ walk, ferry }: Leg) {
  if (ferry) return `${walk} min walk and ${ferry} min on the harbour bus`
  return walk > 40 ? `${walk} min walk, or take a bus` : `${walk} min walk`
}

function describeHours({ place }: Stop, day: number) {
  const hours = place.hours[day]
  return hours ? `Too late: it closes at ${clock(hours[1] * 60)}.` : 'Closed all day.'
}
