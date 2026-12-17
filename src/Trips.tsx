import { describeGroup, openTrip } from './account.ts'
import { CityPhoto } from './CityPhoto.tsx'
import { cityOf } from './cities/index.ts'
import { formatMonth, formatRange } from './dates.ts'
import type { Trip } from './trips.ts'

/** Every trip. They come in with the soonest first. */
export function Trips({ trips, today }: { trips: Trip[]; today: string }) {
  const coming = trips.filter((trip) => trip.dates.end >= today)
  const past = trips.filter((trip) => trip.dates.end < today).reverse()
  return (
    <main className="trips">
      <h1>Your trips</h1>
      <a className="button ink" href="#new">
        Plan a new trip
      </a>
      <TripList trips={coming} describe={(trip) => formatRange(trip.dates)} />
      {past.length > 0 && <h2>Been there</h2>}
      <TripList trips={past} describe={(trip) => formatMonth(trip.dates.start)} />
    </main>
  )
}

const TripList = ({ trips, describe }: { trips: Trip[]; describe: (trip: Trip) => string }) => (
  <ul>
    {trips.map((trip) => (
      <li key={trip.id} data-city={trip.city}>
        <a href="#trip" onClick={() => openTrip(trip.id)}>
          <CityPhoto city={cityOf(trip.city)} isSmall />
          <span>
            <b>{cityOf(trip.city).name}</b>
            {describe(trip)}
            {describeGroup(trip) && <small>{describeGroup(trip)}</small>}
          </span>
        </a>
      </li>
    ))}
  </ul>
)
