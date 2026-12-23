import { useState, type FormEvent } from 'react'
import { addressOf, changePart, titleOfTrip } from './account.ts'
import { cityOf, guideOf } from './cities/index.ts'
import { countDays, dayName, fromField, hasDates, toField } from './dates.ts'
import { isInSeason, monthsIn } from './places.ts'
import type { By, Part, Trip } from './trips.ts'
import { journeyTo, lookUp, usualWay, waysFor } from './way.ts'

const NOTES: Record<By, string> = {
  train: 'Train number or platform',
  bus: 'Bus number or stop',
  flight: 'Flight number or terminal',
  car: 'Where you pick it up',
  walk: 'Which path you take',
  bike: 'Where you hire the bikes',
  boat: 'Boat name or pier',
}

/** How someone gets to a city from the one before it. The days on both sides make room for it. */
export default function WayForm({ trip, part }: { trip: Trip; part: Part }) {
  const { from, by: saved, way, km } = journeyTo(trip, trip.parts.indexOf(part))!
  const [by, setBy] = useState(saved)
  const [isEarly, setEarly] = useState(way?.early === true)
  const [a, b] = [cityOf(from.city), cityOf(part.city)]
  const between = guideOf(b.id)?.between && guideOf(a.id)?.between
  const isSharedDay = from.dates.end >= part.dates.start
  const day = isEarly && !isSharedDay ? from.dates.end : part.dates.start
  const boat = guideOf(a.id)?.boat && guideOf(b.id)?.boat
  const isNoBoat = by === 'boat' && !!boat && hasDates(part.dates) && !isInSeason({ months: boat }, Number(day.slice(5, 7)))

  const save = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const data = new FormData(event.currentTarget)
    const note = String(data.get('note')).trim()
    const early = isEarly && !isSharedDay
    changePart(trip, part, {
      way: { from: from.id, by, leaves: fromField(data.get('leaves')), arrives: fromField(data.get('arrives')), ...(early && { early }), ...(note && { note }) },
    })
    location.hash = addressOf(trip)
  }

  return (
    <main className="settings way">
      <a className="back" href={addressOf(trip)}>
        {titleOfTrip(trip)}
      </a>
      <h1>
        From <span data-city={a.id}>{a.name}</span> to <span data-city={b.id}>{b.name}</span>
      </h1>
      <form onSubmit={save}>
        <div className="pace" role="radiogroup" aria-label="How you get there" aria-describedby={isNoBoat ? 'boat-note' : undefined}>
          {waysFor(km, usualWay(km), way?.by).map((name) => (
            <label key={name}>
              <input type="radio" name="by" checked={by === name} onChange={() => setBy(name)} />
              <span>{name[0].toUpperCase() + name.slice(1)}</span>
            </label>
          ))}
          {/* Always there, so that it's read out when it appears while someone chooses. The description is for coming back to the group */}
          <div role="status">
            {isNoBoat && (
              <p id="boat-note" className="note">
                The coast boat runs only {monthsIn(boat!)}.
              </p>
            )}
          </div>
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
            <input type="time" name="leaves" defaultValue={toField(way?.leaves)} />
          </label>
          <label>
            Arrives
            <input type="time" name="arrives" defaultValue={toField(way?.arrives)} />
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
        {between && (
          <>
            <h2>Getting between the towns</h2>
            <p className="prose">{between}</p>
          </>
        )}
        <button className="button ink">Save</button>
      </form>
    </main>
  )
}
