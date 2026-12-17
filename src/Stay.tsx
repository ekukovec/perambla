import { useState, type FormEvent } from 'react'
import { changePart, openPart, problem, titleOfTrip } from './account.ts'
import { cityOf } from './cities/index.ts'
import { countDays, dayName, clock } from './dates.ts'
import { findHotel, type Found } from './hotel.ts'
import type { Part, Trip } from './trips.ts'
import { describeJourney, journeyTo } from './way.ts'

/** Where each day starts and ends, and when the first and the last one do. */
export default function Stay({ trip, part }: { trip: Trip; part: Part }) {
  const { dates, hotel, arrive, depart, kept } = part
  const city = cityOf(part.city)
  const index = trip.parts.indexOf(part)
  const [there, on] = [journeyTo(trip, index), journeyTo(trip, index + 1)]
  const [found, setFound] = useState<Found[]>()
  const [error, setError] = useState('')
  const [isBusy, setBusy] = useState(false)

  const attempt = async (work: () => Promise<void>, otherwise: string) => {
    setBusy(true)
    setError('')
    await work().catch((status) => setError(problem(status, otherwise)))
    setBusy(false)
  }
  const search = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const text = String(new FormData(event.currentTarget).get('hotel')).trim()
    if (text) void attempt(async () => setFound(await findHotel(city, text)), 'The search didn’t work. Try again in a moment.')
  }
  const choose = ({ name, at }: Found) => {
    changePart(trip, part, { hotel: { name, at } })
    setFound(undefined)
  }

  const toMinutes = (time: string) => (time ? Number(time.slice(0, 2)) * 60 + Number(time.slice(3)) : undefined)
  const toTime = (minutes?: number) => (minutes === undefined ? '' : clock(minutes).padStart(5, '0'))

  return (
    <main className="settings stay">
      <a className="back" href="#trip">
        {titleOfTrip(trip)}
      </a>
      <h1>{trip.parts.length > 1 ? `Where you stay in ${city.name}` : 'Where you stay'}</h1>
      <p className="prose">Each day starts and ends at your hotel, so the walks add up.</p>
      {hotel && (
        <div className="chosen">
          <p>{hotel.name}</p>
          <button className="quiet" onClick={() => changePart(trip, part, { hotel: undefined })}>
            Remove
          </button>
        </div>
      )}
      <form key={hotel?.name} onSubmit={search}>
        <label className="field">
          {hotel ? 'Another hotel or address' : 'Hotel or address'}
          <input name="hotel" type="search" required maxLength={200} autoComplete="off" aria-describedby="hotel-error" />
        </label>
        <p className="error" id="hotel-error" role="alert">
          {error}
        </p>
        <button className="button ink" disabled={isBusy}>
          Search
        </button>
      </form>
      <div role="status">
        {found?.length === 0 && (
          <p className="note">Nothing found in {city.name}. Try the street and number, without the name.</p>
        )}
      </div>
      {!!found?.length && (
        <ul className="swaps">
          {found.map((place) => (
            <li key={place.id}>
              <button disabled={isBusy} onClick={() => choose(place)}>
                {place.name}
                <span>{place.address}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      <p className="small">
        Search by <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>.
      </p>

      <h2>When you’re there</h2>
      {(!there || !on) && (
        <>
          <p className="prose">Count from the city, not the airport. Leave these empty if you don’t know yet.</p>
          <div className="date-fields">
            {!there && (
              <label>
                {dayName(dates, 0)}, in the city from
                <input type="time" defaultValue={toTime(arrive)} onChange={(e) => changePart(trip, part, { arrive: toMinutes(e.target.value) })} />
              </label>
            )}
            {!on && (
              <label>
                {dayName(dates, countDays(dates) - 1)}, leave the city at
                <input type="time" defaultValue={toTime(depart)} onChange={(e) => changePart(trip, part, { depart: toMinutes(e.target.value) })} />
              </label>
            )}
          </div>
        </>
      )}
      <ul className="rows">
        {[there, on].map(
          (journey) =>
            journey && (
              <li key={journey.to.id}>
                <a href="#way" onClick={() => openPart(journey.to.id)}>
                  {describeJourney(journey)}
                </a>
              </li>
            ),
        )}
      </ul>
      <a className="button" href={kept.length ? '#plan' : '#places'}>
        {kept.length ? 'See your plan' : 'Choose places'}
      </a>
    </main>
  )
}
