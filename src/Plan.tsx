import { useState } from 'react'
import { describeGroup, isMine } from './account.ts'
import { places } from './cities/index.ts'
import { cityNow, weekday } from './dates.ts'
import { Map } from './Map.tsx'
import { clock, describeLeg, minutesOf, roundUp, schedule, startOf, swapsFor, walkingMinutes, wayBack, type Stop, type Swap } from './plan.ts'
import type { Trip } from './trips.ts'
import { useOffline, usePlan } from './usePlan.ts'

export default function Plan({ trip }: { trip: Trip }) {
  const [chosen, setDay] = useState(0)
  const [swapping, setSwapping] = useState<string>()
  const [rearranging, setRearranging] = useState(false)
  const { kept, days, dayDates, calendar, setDays } = usePlan(trip)
  const offline = useOffline()

  // Someone else can make the trip shorter while a later day is open
  const day = Math.min(chosen, days.length - 1)
  const ids = days[day]
  const { hotel } = trip
  const today = calendar[day]
  const stops = schedule(ids, today)
  const walking = walkingMinutes(stops, today)
  const back = wayBack(stops, today)
  const left = places.filter((place) => kept.includes(place.id) && !days.flat().includes(place.id))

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
      <Map city={trip.city} stops={stops} hotel={hotel} back={back} />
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
          {day === 0 && trip.arrive !== undefined && <p className="note">You’re in the city from {clock(trip.arrive)}.</p>}
          {today.end !== undefined && <p className="note">You leave the city at {clock(today.end)}.</p>}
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
                  <p className="prose">{stop.place.why}</p>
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
                      dayName={(index) => weekday(dayDates[index])}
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
          {dayDates.includes(cityNow().date) && (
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
          <a className="quiet" href="#together">
            {describeGroup(trip) ?? 'Plan together'}
          </a>
          {isMine(trip) && kept.length > 0 && (
            <a className="quiet" href="#publish">
              Put this plan online
            </a>
          )}
          <a className="quiet" href="#trips">
            Your trips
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

function describeHours({ place }: Stop, day: number) {
  const hours = place.hours[day]
  return hours ? `Too late: it closes at ${clock(hours[1] * 60)}.` : 'Closed all day.'
}
