import { useEffect, useState } from 'react'
import { openPart, titleOfTrip } from './account.ts'
import { cityOf, cityWith, placeOf } from './cities/index.ts'
import { cityNow, dayName, hasDates, weekday, clock } from './dates.ts'
import { Map } from './Map.tsx'
import { areaAt, pointOf } from './maps.ts'
import { describeLeg, hoursOn, minutesOf, roundUp, schedule, startOf, swapsFor, walkingMinutes, wayBack, type Stop, type Swap } from './plan.ts'
import type { Part, Trip } from './trips.ts'
import { suggestPlaces } from './suggestions.ts'
import { useOffline, usePlan } from './usePlan.ts'
import { notesFor } from './way.ts'

export default function Plan({ trip, part, startDay }: { trip: Trip; part: Part; startDay: number }) {
  const [chosen, setDay] = useState(startDay)
  const [swapping, setSwapping] = useState<string>()
  const [rearranging, setRearranging] = useState(false)
  const { kept, days, dayDates, calendar, setDays } = usePlan(trip, part)
  const offline = useOffline()

  // Someone else can make the trip shorter while a later day is open
  const day = Math.min(chosen, days.length - 1)
  const ids = days[day]
  const { hotel, dates } = part
  const today = calendar[day]
  const stops = schedule(ids, today)
  const walking = walkingMinutes(stops, today)
  const back = wayBack(stops, today)
  const left = kept.filter((id) => !days.flat().includes(id)).map((id) => placeOf(id)!)
  const city = cityOf(part.city)
  // To have something to swap with. Without a connection, that's only what is on the trip already
  useEffect(() => void (city.town && suggestPlaces(city.id).catch(() => {})), [city])

  const openDay = (index: number) => {
    setDay(index)
    setSwapping(undefined)
    setRearranging(false)
  }
  const move = (index: number, by: number) => {
    const next = [...ids]
    next.splice(index + by, 0, ...next.splice(index, 1))
    setDays(days.with(day, next))
  }
  const swap = (old: string, { place, days: next, fromDay }: Swap) => {
    // A new place takes the old one's spot in your kept places too
    const isNew = fromDay === undefined && !kept.includes(place.id)
    const nextKept = isNew ? kept.map((id) => (id === old ? place.id : id)) : kept
    setDays(next, nextKept)
    setSwapping(undefined)
  }

  return (
    <main className="plan">
      <a className="on-map" href="#trip">
        {titleOfTrip(trip)}
      </a>
      <Map city={city.id} stops={stops} hotel={hotel} back={back} />
      <div className="day">
        <div className="plan-nav">
          <div className="filters" role="group" aria-label="Choose a day">
            {dayDates.map((date, i) => (
              <button key={date} aria-pressed={i === day} aria-label={dayName(dates, i)} onClick={() => openDay(i)}>
                {dayName(dates, i, 'short')}
              </button>
            ))}
          </div>
        </div>
        <header className="day-head">
          <h1>{hasDates(dates) ? weekday(dayDates[day]) : dayName(dates, day)}</h1>
          <p className="note">
            {stops.length === 0
              ? 'Nothing planned yet.'
              : `${count(stops.length, 'stop')}${walking ? `, ${count(walking, 'minute')} of walking` : ''}`}
          </p>
          {notesFor(trip, part, dayDates[day]).map(({ text, isOpen, to }) => (
            <p key={text} className="note">
              {text}{' '}
              {isOpen && (
                <a href="#way" onClick={() => openPart(to)}>
                  Add the times
                </a>
              )}
            </p>
          ))}
        </header>
        <ol className="timeline">
          {hotel && stops.length > 0 && (
            <li className="stop home">
              <span className="time">{clock(startOf(today).leave)}</span>
              <p>From {hotel.name}</p>
            </li>
          )}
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
                  {stop.place.why && <p className="prose">{stop.place.why}</p>}
                  {stop.place.open && <p className="note">Open {stop.place.open}</p>}
                  {stop.closed && <p className="closed">{describeHours(stop, today.weekday)}</p>}
                  {stop.late && !stop.closed && <p className="closed">Too late: you leave the city at {clock(today.end!)}.</p>}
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
                      swaps={swapsFor(days, day, i, calendar)}
                      dayName={(index) => dayName(dates, index)}
                      onSwap={(choice) => swap(stop.place.id, choice)}
                    />
                  )}
                </div>
              </div>
            </li>
          ))}
          {hotel && back && (
            <li>
              <p className="leg">{describeLeg(back)}</p>
              <div className="stop home">
                <span className="time">{clock(roundUp(stops.at(-1)!.leave + minutesOf(back)))}</span>
                <p>Back at {hotel.name}</p>
              </div>
            </li>
          )}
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
          {dayDates.includes(cityNow(city.zone).date) && (
            <a className="quiet" href="#today">
              Back to today
            </a>
          )}
          <a className="quiet" href="#places">
            Change your places
          </a>
          <a className="quiet" href="#stay">
            {hotel ? 'Change your hotel or times' : 'Add your hotel and arrival times'}
          </a>
          <p>
            {city.town
              ? 'We don’t know the opening hours here, so check them before you go.'
              : hasDates(dates)
              ? 'Opening hours can differ on public holidays, so check before you go.'
              : 'Once you choose your dates, the plan takes the opening hours of each day into account.'}
          </p>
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
              {swap.fromDay === undefined ? swap.place.area || areaAt(cityWith(swap.place.id).id, pointOf(swap.place.id)) || swap.place.kind : `Trade with ${dayName(swap.fromDay)}`},{' '}
              {count(swap.minutes, 'minute')} of walking that day
            </span>
          </button>
        </li>
      ))}
    </ul>
  )
}

const count = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`

function describeHours({ place }: Stop, day?: number) {
  const hours = hoursOn(place, day)
  return hours ? `Too late: it closes at ${clock(hours[1] * 60)}.` : 'Closed all day.'
}
