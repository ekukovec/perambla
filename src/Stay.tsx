import { useState, type FormEvent } from 'react'
import { changeTrip, problem } from './account.ts'
import { cityOf } from './cities/index.ts'
import { weekday } from './dates.ts'
import { findHotel, withWalks, type Found } from './hotel.ts'
import { clock } from './plan.ts'
import type { Trip } from './trips.ts'

/** Where each day starts and ends, and when the first and the last one do. */
export default function Stay({ trip }: { trip: Trip }) {
  const { dates, hotel, arrive, depart } = trip
  const city = cityOf(trip.city)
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
  const choose = (place: Found) =>
    attempt(async () => {
      changeTrip(trip, { hotel: await withWalks(city, place) })
      setFound(undefined)
    }, 'We couldn’t work out the walks from there. Try again in a moment.')

  const toMinutes = (time: string) => (time ? Number(time.slice(0, 2)) * 60 + Number(time.slice(3)) : undefined)
  const toTime = (minutes?: number) => (minutes === undefined ? '' : clock(minutes).padStart(5, '0'))

  return (
    <main className="settings stay">
      <a className="back" href={trip.kept.length ? '#plan' : '#city'}>
        {trip.kept.length ? 'Your plan' : city.name}
      </a>
      <h1>Where you stay</h1>
      <p className="prose">Each day starts and ends at your hotel, so the walks add up.</p>
      {hotel && (
        <div className="chosen">
          <p>{hotel.name}</p>
          <button className="quiet" onClick={() => changeTrip(trip, { hotel: undefined })}>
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
              <button disabled={isBusy} onClick={() => void choose(place)}>
                {place.name}
                <span>{place.address}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      <p className="small">
        Search and walks by <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>.
      </p>

      <h2>When you’re there</h2>
      <p className="prose">Count from the city, not the airport. Leave these empty if you don’t know yet.</p>
      <div className="date-fields">
        <label>
          {weekday(dates.start)}, in the city from
          <input type="time" defaultValue={toTime(arrive)} onChange={(e) => changeTrip(trip, { arrive: toMinutes(e.target.value) })} />
        </label>
        <label>
          {weekday(dates.end)}, leave the city at
          <input type="time" defaultValue={toTime(depart)} onChange={(e) => changeTrip(trip, { depart: toMinutes(e.target.value) })} />
        </label>
      </div>
      <a className="button" href={trip.kept.length ? '#plan' : '#places'}>
        {trip.kept.length ? 'See your plan' : 'Choose places'}
      </a>
    </main>
  )
}
