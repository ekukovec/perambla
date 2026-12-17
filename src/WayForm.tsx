import { useState, type FormEvent } from 'react'
import { changePart, titleOfTrip } from './account.ts'
import { cityOf } from './cities/index.ts'
import { countDays, dayName, hasDates, clock } from './dates.ts'
import { ways, type By, type Part, type Trip } from './trips.ts'
import { journeyTo, lookUp } from './way.ts'

const NOTES: Record<By, string> = {
  train: 'Train number or platform',
  bus: 'Bus number or stop',
  flight: 'Flight number or terminal',
  car: 'Where you pick it up',
}

/** How someone gets to a city from the one before it. The days on both sides make room for it. */
export default function WayForm({ trip, part }: { trip: Trip; part: Part }) {
  const { from, by: usual, way } = journeyTo(trip, trip.parts.indexOf(part))!
  const [by, setBy] = useState(usual)
  const [isEarly, setEarly] = useState(way?.early === true)
  const [a, b] = [cityOf(from.city), cityOf(part.city)]
  const isSharedDay = from.dates.end >= part.dates.start
  const day = isEarly && !isSharedDay ? from.dates.end : part.dates.start
  const toTime = (minutes?: number) => (minutes === undefined ? '' : clock(minutes).padStart(5, '0'))

  const save = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const data = new FormData(event.currentTarget)
    const read = (name: string) => {
      const time = String(data.get(name))
      return time ? Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5)) : undefined
    }
    const note = String(data.get('note')).trim()
    const early = isEarly && !isSharedDay
    changePart(trip, part, {
      way: { from: from.id, by, leaves: read('leaves'), arrives: read('arrives'), ...(early && { early }), ...(note && { note }) },
    })
    location.hash = '#trip'
  }

  return (
    <main className="settings way">
      <a className="back" href="#trip">
        {titleOfTrip(trip)}
      </a>
      <h1>
        From <span data-city={a.id}>{a.name}</span> to <span data-city={b.id}>{b.name}</span>
      </h1>
      <form onSubmit={save}>
        <div className="pace" role="radiogroup" aria-label="How you get there">
          {ways.map((name) => (
            <label key={name}>
              <input type="radio" name="by" checked={by === name} onChange={() => setBy(name)} />
              <span>{name[0].toUpperCase() + name.slice(1)}</span>
            </label>
          ))}
        </div>
        {isSharedDay ? (
          <p className="note">{dayName(part.dates, 0)}</p>
        ) : (
          <fieldset>
            <legend>Which day?</legend>
            <label>
              <input type="radio" name="day" checked={isEarly} onChange={() => setEarly(true)} />
              <span>{dayName(from.dates, countDays(from.dates) - 1)}</span>
            </label>
            <label>
              <input type="radio" name="day" checked={!isEarly} onChange={() => setEarly(false)} />
              <span>{dayName(part.dates, 0)}</span>
            </label>
          </fieldset>
        )}
        <div className="date-fields">
          <label>
            Leaves
            <input type="time" name="leaves" defaultValue={toTime(way?.leaves)} />
          </label>
          <label>
            Arrives
            <input type="time" name="arrives" defaultValue={toTime(way?.arrives)} />
          </label>
        </div>
        <label className="field">
          Number or note
          <input name="note" maxLength={200} autoComplete="off" defaultValue={way?.note} placeholder={NOTES[by]} />
        </label>
        <p>
          <a className="quiet" href={lookUp(by, from, part, hasDates(part.dates) ? day : undefined)} target="_blank" rel="noreferrer">
            Look up connections
          </a>
        </p>
        <p className="small">Opens Google {by === 'flight' ? 'Flights' : 'Maps'} with the two cities filled in. Use the times on each city’s own clock.</p>
        <button className="button ink">Save</button>
      </form>
    </main>
  )
}
