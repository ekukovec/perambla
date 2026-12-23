import { describeGroup, nameOfTrip, openTrip, titleOfTrip } from './account.ts'
import { CityPhoto } from './CityPhoto.tsx'
import { cityOf } from './cities/index.ts'
import { formatMonth, formatRange } from './dates.ts'
import { Drafts } from './Drafts.tsx'
import { datesOf, overlapping, type Trip } from './trips.ts'

/** Every trip: the unsaved ones first, then the others with the soonest first. */
export function Trips({ trips, today }: { trips: Trip[]; today: string }) {
  const saved = trips.filter((trip) => !trip.unsaved)
  const coming = saved.filter((trip) => datesOf(trip).end >= today)
  const past = saved.filter((trip) => datesOf(trip).end < today).reverse()
  return (
    <main className="trips">
      <h1>Your trips</h1>
      <a className="button ink" href="#new">
        Plan a new trip
      </a>
      <Drafts trips={trips.filter((trip) => trip.unsaved)} />
      <TripList trips={coming} all={trips} describe={(trip) => formatRange(datesOf(trip))} />
      {past.length > 0 && <h2>Been there</h2>}
      <TripList trips={past} describe={(trip) => formatMonth(datesOf(trip).start)} />
    </main>
  )
}

type ListProps = { trips: Trip[]; describe: (trip: Trip) => string; all?: Trip[]; /** Under it, in slate. Who's coming, without */ note?: (trip: Trip) => string }

/** With `all`, a trip that shares days with another says so. Since there's one trip per date, that's an old one. */
export const TripList = ({ trips, describe, all = [], note }: ListProps) => (
  <ul>
    {trips.map((trip) => {
      const [other] = overlapping(all, datesOf(trip), trip.id)
      return (
        <li key={trip.id} data-city={trip.parts[0].city}>
          <a href="#trip" onClick={() => openTrip(trip.id)}>
            <CityPhoto city={cityOf(trip.parts[0].city)} isSmall />
            <span>
              <b>{titleOfTrip(trip)}</b>
              {describe(trip)}
              {(note ?? describeGroup)(trip) && <small>{(note ?? describeGroup)(trip)}</small>}
            </span>
          </a>
          {other && (
            <p className="overlap">
              This overlaps with {nameOfTrip(other)}. Change the dates of one.{' '}
              <a className="quiet" href="#change" onClick={() => openTrip(trip.id)}>
                Change dates
              </a>
            </p>
          )}
        </li>
      )
    })}
  </ul>
)
