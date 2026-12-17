import { describeGroup, openTrip, startTrip, type User } from './account.ts'
import { cities, cityOf, nextCity } from './cities/index.ts'
import { countDays, formatRange } from './dates.ts'
import type { Trip } from './trips.ts'

const count = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`
const open = (trip: Trip) => ({ href: trip.kept.length ? '#plan' : '#city', onClick: () => openTrip(trip.id) })

const describe = ({ kept, dates }: Trip) =>
  kept.length ? `${count(kept.length, 'place')} kept, ${count(countDays(dates), 'day')} planned` : 'No places kept yet'

/** The first screen after logging in. `trips` start with the soonest. */
export function Trips({ user, trips, today }: { user: User; trips: Trip[]; today: string }) {
  const [next, ...later] = trips.filter((trip) => trip.dates.end >= today)
  const past = trips.filter((trip) => trip.dates.end < today).reverse()
  return (
    <main className="trips">
      <Masthead user={user} />
      <h1>Your trips</h1>
      {next && (
        <a className="next-trip" data-city={next.city} {...open(next)}>
          <img src={cityOf(next.city).photo.src} alt={cityOf(next.city).photo.alt} />
          <h2>{cityOf(next.city).name}</h2>
          <p>{formatRange(next.dates)}</p>
          <p className="note">{describe(next)}</p>
          {describeGroup(next) && <p className="note">{describeGroup(next)}</p>}
        </a>
      )}
      <div className="other-trips">
        {later.length > 0 && <h3>Later</h3>}
        <TripList trips={later} />
        {past.length > 0 && <h3>Been there</h3>}
        <TripList trips={past} />
        <a className="button ink" href="#new">
          Plan a new trip
        </a>
      </div>
    </main>
  )
}

const TripList = ({ trips }: { trips: Trip[] }) => (
  <ul>
    {trips.map((trip) => (
      <li key={trip.id} data-city={trip.city}>
        <a {...open(trip)}>
          <img src={cityOf(trip.city).photo.src} alt="" />
          <span>
            <b>{cityOf(trip.city).name}</b>
            {formatRange(trip.dates)}, {trip.dates.start.slice(0, 4)}
            {describeGroup(trip) && <small>{describeGroup(trip)}</small>}
          </span>
        </a>
      </li>
    ))}
  </ul>
)

/** For a new trip, and for someone without any trips. */
export function ChooseCity({ user, isFirst }: { user: User | null; isFirst: boolean }) {
  return (
    <main className="cities">
      <Masthead user={user} />
      <h1>{isFirst ? 'Where to first?' : 'Where to next?'}</h1>
      <p className="prose">Choose a city and keep the places you like.</p>
      {cities.map(({ id, name, why, photo }) => (
        <a key={id} className="city" data-city={id} href="#city" onClick={() => startTrip(id)}>
          <img src={photo.src} alt={photo.alt} />
          <h2>{name}</h2>
          <p className="prose">{why}</p>
        </a>
      ))}
      <div className="city soon">
        <img src={nextCity.photo.src} alt={nextCity.photo.alt} />
        <h2>{nextCity.name}</h2>
        <p className="prose">{nextCity.why}</p>
        <p className="note">Coming next</p>
      </div>
    </main>
  )
}

function Masthead({ user }: { user: User | null }) {
  return (
    <header className="masthead">
      <a href={user ? '#trips' : '/'}>
        <img src="/logo.svg" alt="" />
        Perambla
      </a>
      <a className="quiet" href={user ? '#profile' : '#login'}>
        {user ? user.name || 'Profile' : 'Log in'}
      </a>
    </header>
  )
}
