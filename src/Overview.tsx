import { describeGroup, isMine } from './account.ts'
import { CityPhoto } from './CityPhoto.tsx'
import { cityOf } from './cities/index.ts'
import { cityNow, dayName, formatRange } from './dates.ts'
import { Map } from './Map.tsx'
import { schedule, walkingMinutes } from './plan.ts'
import type { People } from './travel.ts'
import type { Trip } from './trips.ts'
import { usePlan } from './usePlan.ts'

const count = (n: number, one: string, more: string) => `${n} ${n === 1 ? one : more}`

const describePeople = ({ adults, children }: People) =>
  count(adults, 'adult', 'adults') + (children ? ` and ${count(children, 'child', 'children')}` : '')

/** The whole trip on one page: its city, its days, and everything that belongs to it. */
export default function Overview({ trip }: { trip: Trip }) {
  const city = cityOf(trip.city)
  const { kept, days, dayDates, calendar } = usePlan(trip)
  const plans = days.map((ids, i) => schedule(ids, calendar[i]))
  const group = describeGroup(trip)
  const about = [formatRange(trip.dates), trip.people && describePeople(trip.people), group?.replace('With', 'with')]
  const describeDay = (i: number) => {
    if (!plans[i].length) return 'Nothing planned yet'
    // The planner counts minutes, at 75 metres each
    const km = Math.round((walkingMinutes(plans[i], calendar[i]) * 75) / 1000)
    return `${count(plans[i].length, 'place', 'places')}${km ? `, ${km} km on foot` : ''}`
  }
  return (
    <main className="overview" data-city={city.id}>
      <div className="trip">
        <a className="back" href="#trips">
          Trips
        </a>
        <header>
          <CityPhoto city={city} />
          <div>
            <h1>{city.name}</h1>
            <p className="note">{about.filter(Boolean).join(', ')}</p>
          </div>
        </header>
        <div className="city-head">
          <h2>{city.name}</h2>
          <a className="quiet" href="#stay">
            {trip.hotel?.name ?? 'Add a hotel'}
          </a>
        </div>
        <ol className="rows">
          {days.map((_, i) => (
            <li key={i}>
              <a href={`#plan/${i + 1}`}>
                {dayName(trip.dates, i)}
                <span>{describeDay(i)}</span>
              </a>
            </li>
          ))}
        </ol>
        <ul className="rows">
          {dayDates.includes(cityNow(city.zone).date) && kept.length > 0 && (
            <li>
              <a href="#today">
                Today<span>Where to go now</span>
              </a>
            </li>
          )}
          <li>
            <a href="#places">
              Places<span>{kept.length ? `${kept.length} kept` : 'Choose some'}</span>
            </a>
          </li>
          <li>
            <a href="#together">
              Plan together<span>{group ?? 'Only you'}</span>
            </a>
          </li>
          {isMine(trip) && !city.town && kept.length > 0 && (
            <li>
              <a href="#publish">Put this plan online</a>
            </li>
          )}
        </ul>
        <a className="quiet" href="#change">
          Change the trip
        </a>
      </div>
      <Map city={city.id} stops={plans.flat()} hotel={trip.hotel} />
    </main>
  )
}
